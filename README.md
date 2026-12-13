# Radar do Estudante (Não Oficial)

Organizador estudantil independente em formato **PWA (Progressive Web App)** criado para facilitar o acompanhamento de **notas trimestrais**, **distribuição de pontos**, **cruzamento Nota × Frequência**, **Exame Final / NAF**, **IRA ponderado**, **grade horária semanal e calendário mensal**, **prazos e notas do Moodle (AVA)**, **flashcards** e **horas complementares (ACC)** em um só lugar.

> **Aviso:** Esta é uma ferramenta estudantil independente e **não possui vínculo oficial com o IFMG, SUAP ou Moodle**. Por padrão, todos os dados ficam salvos localmente no navegador do próprio estudante (*local-first*).

---

## Principais Funcionalidades

- **Visão Geral, Painel Hoje & Radar de Prioridade:** Mostra aprovação real (cruzando nota e frequência), IRA ponderado por carga horária, margem de faltas (limite de 25%), painel **Hoje** integrado (aulas do dia com botão **Faltei** em 1 toque + checklist diário) e recomendação automática do que estudar primeiro.
- **Boletim Trimestral, Rec Final & Margem em Aulas:** Calcula a nota prevalecente de cada trimestre (`Rec > Nota ? Rec : Nota`), meta por etapa aberta, regra oficial de **Recuperação Final (`30 ≤ Nota < 60` → precisa tirar `≥ 60` pts na Rec Final)** e margem exata de aulas restantes por matéria.
- **Detalhamento de Avaliações:** Acompanha provas, listas e trabalhos dentro de cada trimestre no modal **Detalhar** e no painel expansível do Boletim, além de importar do SUAP ou PDF oficial.
- **Grade Horária, Calendário Mensal & Pacote da Turma:** Carrega aulas do SUAP (com tabela oficial do IFMG Campus Betim e calibrador de horários), exibe **feriados e provas na grade semanal**, oferece visão de **Calendário Mensal (`Semana / Dia / Mês`)**, exporta **PNG / `.ics`** e permite compartilhar o **Pacote da Turma** (`.radarturma.json` ou link `#turma=...` sem nenhum dado pessoal).
- **Moodle (AVA) com Chave Mobile sem CORS & Provas/Trabalhos:** Centraliza entregas do AVA (corte automático de atrasos > 7 dias), puxa **Notas do AVA**, aceita conexão direta via **Chave Mobile do Moodle** (funcionando direto no GitHub Pages sem relay) e organiza **Provas & Trabalhos** presenciais.
- **Estudos & IA, Flashcards, Pomodoro & Horas ACC:** Inclui guias de estudo (Wikipédia + Google Books + Gemini opcional), OCR local no navegador, leitura de PDF até 25 MB, **Flashcards de revisão ativa**, **Pomodoro**, livros com citação ABNT automática, biblioteca de vídeos e hub completo de **Horas Complementares (ACC)** por categoria.
- **PWA Offline, Impressão A4 & Share Target Android:** Arquitetura modular (`index.html`, `styles.css` e `app.js`), CSP ativa, acessibilidade nos modais, impressão A4 limpa (`Ctrl+P`), blindagem de armazenamento offline e recebimento de links/textos compartilhados no Android.

---

## Privacidade & Conformidade LGPD (Local-First)

- **100% Local por padrão:** Sem ativar recursos opcionais de nuvem, nenhum dado pessoal, nota ou tarefa sai do dispositivo (`localStorage` e `IndexedDB`), e nenhum SDK de nuvem é carregado em segundo plano.
- **Sessão SUAP/AVA segura:** Ao conectar ao SUAP/AVA, a comunicação ocorre via HTTPS diretamente com `*.ifmg.edu.br`. A senha nunca é armazenada; apenas o token temporário (até 24h no app) é mantido localmente e jamais é enviado à nuvem.
- **Sync Celular ↔ PC opcional (Opt-in com proteção anti-conflito):** Somente se o estudante clicar em *Entrar com Google*, os dados de organização (sem senhas ou tokens do IFMG) são sincronizados na própria conta Google (Firebase Auth / Firestore isolado por `uid`), preservando edições offline mais recentes e permitindo **Apagar Dados da Nuvem** em 1 clique.

---

## Arquivos de Publicação (GitHub Pages)

| Arquivo | Função |
| :--- | :--- |
| `index.html` | Estrutura HTML semântica, CSP, cabeçalho, abas e modais acessíveis |
| `styles.css` | Estilos principais, variáveis de tema, impressão A4 e utilitários CSS offline |
| `app.js` | Lógica completa da aplicação, parsers SUAP/PDF/ICS, ferramentas de estudo e sync |
| `manifest.json` | Manifesto PWA instalável com `share_target`, atalhos e ícones `any` + `maskable` |
| `sw.js` | Service Worker (`v59`) para cache offline do App Shell e atualização automática |
| `logo-radar.png` / `logo-radar.svg` | Ícones principais da aplicação |
| `logo-radar-maskable.svg` | Ícone adaptável com margem de segurança para Android (maskable icon) |
| `firebase-applet-config.json` | Configuração pública do projeto Firebase (carregada apenas sob opt-in no Sync Google) |
| `firebase-messaging-sw.js` | Worker dedicado para notificações web push (FCM opcional) |
| `README.md` | Documentação do repositório |

---

## Como Publicar ou Atualizar no GitHub Pages

1. Acesse seu repositório no GitHub (`eduardocoliveira8-afk/radar-do-estudante`).
2. Clique em **Add file** → **Upload files** e arraste todos os arquivos da pasta `publicar-online` (ou descompacte `publicar-online.zip`).
3. Clique em **Commit changes** para publicar.
4. Em cerca de 1 minuto a nova versão (`v57`) estará no ar (quem já instalou o app verá o aviso **Nova versão pronta · Atualizar** automaticamente).


## Autorizar no SUAP

A versão 72 inclui a opção de autorização no servidor do IFMG. Enquanto o cadastro estiver vazio, o botão aparece desativado. O login anterior continua disponível.

Para ativar a função, obtenha do IFMG um cadastro de cliente público com código de autorização, PKCE S256 e os escopos de leitura aprovados. Para o site atual, o endereço de retorno é `https://eduardocoliveira8-afk.github.io/radar-do-estudantev1/suap-retorno.html`. Cadastre exatamente o endereço final e preencha somente `clientId` e `scopes` em `suap-oauth.js`.

A sessão por autorização fica nesta aba até expirar. A autorização abre a prévia do boletim para conferência. Para incluir avaliações individuais, o IFMG precisa informar qual rota de leitura e quais permissões liberam os lançamentos por matéria e etapa.
