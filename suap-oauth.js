const origin = 'https://suap.ifmg.edu.br';
const callbackUrl = new URL('./suap-retorno.html', import.meta.url);
const radarUrl = new URL('./', import.meta.url);
radarUrl.searchParams.set('tab', 'suap');

const pendingKey = 'radar.suap.oauth.pending.v1';
const resultKey = 'radar.suap.oauth.result.v1';
const pendingLifetime = 10 * 60 * 1000;

// Preencha apenas com o ID público e os escopos aprovados no cadastro do IFMG.
const configuration = {
  clientId: '',
  scopes: []
};

export function oauthAvailable() {
  const validId = /^[A-Za-z0-9._-]{5,180}$/.test(configuration.clientId);
  const validScopes = configuration.scopes.length > 0 && configuration.scopes.every(
    scope => /^[A-Za-z0-9._:-]{1,80}$/.test(scope)
  );
  return Boolean(
    callbackUrl.protocol === 'https:' && globalThis.crypto?.subtle &&
    validId && validScopes
  );
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function randomValue() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function startSuapOAuth() {
  if (!oauthAvailable()) return false;
  const state = randomValue();
  const verifier = randomValue();
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = new URL('/o/authorize/', origin);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: configuration.clientId,
    redirect_uri: callbackUrl.href,
    scope: configuration.scopes.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256'
  }).toString();
  sessionStorage.removeItem(resultKey);
  sessionStorage.setItem(pendingKey, JSON.stringify({
    state, verifier, clientId: configuration.clientId, redirect: callbackUrl.href, createdAt: Date.now()
  }));
  location.assign(url.href);
  return true;
}

function finish(result) {
  sessionStorage.setItem(resultKey, JSON.stringify({ ...result, receivedAt: Date.now() }));
  location.replace(radarUrl.href);
}

export function takeSuapOAuthResult() {
  try {
    const raw = sessionStorage.getItem(resultKey);
    if (!raw) return null;
    sessionStorage.removeItem(resultKey);
    const result = JSON.parse(raw);
    if (!Number.isFinite(result.receivedAt) || Date.now() - result.receivedAt > 60_000 || result.receivedAt > Date.now()) {
      return { error: 'O retorno da autorização expirou. Autorize o Radar novamente.' };
    }
    return result;
  } catch {
    return null;
  }
}

async function completeAuthorization(status) {
  const params = new URLSearchParams(location.search);
  history.replaceState(null, '', callbackUrl.pathname);
  try {
    if (!oauthAvailable()) throw new Error('O Radar ainda não tem uma autorização SUAP habilitada.');
    const pending = JSON.parse(sessionStorage.getItem(pendingKey) || 'null');
    const elapsed = Date.now() - Number(pending?.createdAt);
    if (
      !pending || params.getAll('state').length !== 1 || params.get('state') !== pending.state ||
      !Number.isFinite(elapsed) || elapsed < 0 || elapsed > pendingLifetime ||
      pending.clientId !== configuration.clientId || pending.redirect !== callbackUrl.href ||
      !/^[A-Za-z0-9_-]{43}$/.test(pending.verifier) ||
      (params.has('iss') && params.get('iss')?.replace(/\/$/, '') !== origin)
    ) {
      throw new Error('A solicitação expirou ou não pertence a esta aba. Inicie uma nova autorização no Radar.');
    }
    sessionStorage.removeItem(pendingKey);
    if (params.has('error')) {
      finish({ error: params.get('error') === 'access_denied' ? 'Autorização cancelada no SUAP.' : 'O SUAP não autorizou a conexão.' });
      return;
    }
    const code = params.get('code');
    if (params.getAll('code').length !== 1 || !code || code.length > 2048) {
      throw new Error('O SUAP não retornou um código válido.');
    }
    const response = await fetch(new URL('/o/token/', origin), {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: configuration.clientId,
        code,
        redirect_uri: callbackUrl.href,
        code_verifier: pending.verifier
      })
    });
    if (!response.ok) throw new Error('O SUAP recusou a troca do código. Confira se o cadastro permite cliente público com PKCE.');
    const token = await response.json();
    const seconds = Number(token.expires_in);
    if (
      String(token.token_type || '').toLowerCase() !== 'bearer' ||
      typeof token.access_token !== 'string' ||
      !/^[A-Za-z0-9._~+/-]{1,8192}=*$/.test(token.access_token) ||
      !Number.isFinite(seconds) || seconds <= 0
    ) {
      throw new Error('O SUAP não retornou uma sessão válida.');
    }
    finish({ accessToken: token.access_token, expiresAt: Date.now() + Math.min(seconds, 86400) * 1000 });
  } catch (error) {
    status.textContent = error instanceof TypeError ? 'Não foi possível conectar ao SUAP. Volte ao Radar e tente novamente.' : error.message;
  }
}

const returnStatus = document.getElementById('suap-return-status');
if (returnStatus) completeAuthorization(returnStatus);
