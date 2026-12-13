/* =========================================================================
       1. ARMAZENAMENTO SEGURO E FUNÇÕES UTILITÁRIAS
       ========================================================================= */
    const STORAGE_KEY = 'radar_estudante_ifmg_trimestral_v3';
    const memStore = {};

    const SafeStorage = {
      get(k) {
        try { return window.localStorage.getItem(k); }
        catch (e) { return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null; }
      },
      set(k, v) {
        try { window.localStorage.setItem(k, v); }
        catch (e) { memStore[k] = String(v); }
      }
    };

    function uid() {
      return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    }

    function safeId(raw) {
      const s = String(raw || '').replace(/[^A-Za-z0-9_-]/g, '');
      return s || uid();
    }

    function escapeHTML(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function normalizeText(str) {
      return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
    }

    function normalizeUrl(raw, fallback) {
      const s = String(raw || '').trim();
      if (!s) return fallback;
      return /^https?:\/\//i.test(s) ? s : 'https://' + s;
    }

    function parseNumOrNull(val) {
      if (val === null || val === undefined) return null;
      let s = String(val).replace(/[\u00a0\s]+/g, '').replace(/%$/, '');
      if (!s || /^[-–—]+$/.test(s)) return null;
      const lastComma = s.lastIndexOf(',');
      const lastDot = s.lastIndexOf('.');
      if (lastComma !== -1 && lastDot !== -1) {
        // "1.234,5" (BR) ou "1,234.5" (US): o último separador é o decimal
        const dec = Math.max(lastComma, lastDot);
        s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1);
      } else if (lastComma !== -1) {
        s = s.slice(0, lastComma).replace(/,/g, '') + '.' + s.slice(lastComma + 1);
      }
      const n = Number(s);
      return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
    }

    /** Converte nota de recuperação garantindo a regra: sempre >= 0 (0 quando vazia/não feita) */
    function parseRecZeroDefault(val) {
      const n = parseNumOrNull(val);
      return n !== null ? n : 0;
    }

    function formatNumBR(num) {
      if (num === null || num === undefined || !Number.isFinite(Number(num))) return '-';
      const n = Math.round(Number(num) * 10) / 10;
      return n.toFixed(1).replace('.', ',');
    }

    function formatCompactBR(num) {
      if (num === null || num === undefined || !Number.isFinite(Number(num))) return '0';
      const n = Math.round(Number(num) * 100) / 100;
      return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
    }

    function toLocalISO(d) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function addDaysISO(offset) {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + offset);
      return toLocalISO(d);
    }

    function daysUntil(isoDate) {
      if (!isoDate) return 999;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [y, m, d] = String(isoDate).split('-').map(Number);
      if (!y || !m || !d) return 999;
      return Math.round((new Date(y, m - 1, d) - today) / 86400000);
    }

    function formatDateBR(isoDate) {
      if (!isoDate) return 'Sem data';
      const p = String(isoDate).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : isoDate;
    }

    function formatDueLabel(isoDate) {
      const diff = daysUntil(isoDate);
      if (diff < -1) return `Atrasada há ${Math.abs(diff)} dias`;
      if (diff === -1) return 'Atrasada (ontem)';
      if (diff === 0) return 'Hoje!';
      if (diff === 1) return 'Amanhã';
      return `Em ${diff} dias`;
    }

    const AVA_MAX_OVERDUE_DAYS = 7;

    /** Regra do AVA: atividade do Moodle com mais de 7 dias de atraso (< -7 dias) não conta mais como pendente */
    function isMoodleExpiredOver7Days(task) {
      if (!task || task.source !== 'moodle' || task.status === 'done') return false;
      return daysUntil(task.dueDate) < -AVA_MAX_OVERDUE_DAYS;
    }

    /** Retorna true apenas para entregas realmente pendentes (exclui concluídas e AVA com > 7 dias de atraso) */
    function isTaskPendingActive(task) {
      if (!task || task.status === 'done') return false;
      if (isMoodleExpiredOver7Days(task)) return false;
      return true;
    }

    function hapticTap(ms = 8) {
      try {
        if (navigator.vibrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          navigator.vibrate(ms);
        }
      } catch (_) {}
    }

    function showToast(message, type = 'info', opts = {}) {
      const box = document.getElementById('toast-container');
      if (!box) return;
      const styles = {
        success: 'bg-emerald-600 text-white',
        warn: 'bg-amber-500 text-slate-950',
        error: 'bg-rose-600 text-white',
        info: 'bg-indigo-600 text-white'
      };
      const el = document.createElement('div');
      el.className = `pointer-events-auto px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg transition-all flex items-center justify-between gap-3 ${styles[type] || styles.info}`;
      const textSpan = document.createElement('span');
      textSpan.className = 'min-w-0';
      textSpan.textContent = message;
      el.appendChild(textSpan);

      let dismissed = false;
      const dismiss = () => {
        if (dismissed) return;
        dismissed = true;
        el.style.opacity = '0';
        el.style.transform = 'translateY(6px)';
        setTimeout(() => el.remove(), 220);
      };

      if (opts && opts.actionLabel && typeof opts.onAction === 'function') {
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = 'px-2.5 py-1 rounded-lg bg-black/20 hover:bg-black/30 text-current text-[11px] font-extrabold uppercase tracking-wide shrink-0 transition';
        actBtn.textContent = opts.actionLabel;
        actBtn.addEventListener('click', () => {
          hapticTap(10);
          dismiss();
          try { opts.onAction(); } catch (_) {}
        });
        el.appendChild(actBtn);
      }

      if (opts && opts.replaceKey) {
        const prev = box.querySelector(`[data-toast-key="${opts.replaceKey}"]`);
        if (prev) prev.remove();
        el.dataset.toastKey = opts.replaceKey;
      }
      while (box.children.length >= 2) {
        box.firstElementChild.remove();
      }
      box.appendChild(el);
      const duration = Number(opts?.duration) > 0 ? Number(opts.duration) : (opts?.actionLabel ? 6000 : 3200);
      setTimeout(dismiss, duration);
    }

    let confirmResolver = null;
    function openConfirmDialog(title, message) {
      document.getElementById('confirm-title').textContent = title;
      document.getElementById('confirm-message').textContent = message;
      openModal('modal-confirm');
      return new Promise(resolve => { confirmResolver = resolve; });
    }
    function closeConfirmDialog(result) {
      closeModal('modal-confirm');
      if (confirmResolver) {
        const fn = confirmResolver;
        confirmResolver = null;
        fn(result);
      }
    }

    const openModalStack = [];
    const modalReturnFocusMap = new Map();
    let closingModalFromPopState = false;

    function getModalFocusableElements(modalEl) {
      if (!modalEl) return [];
      return Array.from(modalEl.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter(el => {
        if (el.closest('.hidden')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 || rect.height > 0;
      });
    }

    function syncBodyModalScrollLock() {
      const hasOpen = openModalStack.some(mid => {
        const el = document.getElementById(mid);
        return el && !el.classList.contains('hidden');
      });
      document.documentElement.classList.toggle('modal-open', hasOpen);
    }

    function openModal(id) {
      const el = document.getElementById(id);
      if (!el) return;
      const wasHidden = el.classList.contains('hidden');
      if (wasHidden && document.activeElement instanceof HTMLElement) {
        modalReturnFocusMap.set(id, document.activeElement);
      }
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      if (!el.hasAttribute('aria-labelledby') && !el.hasAttribute('aria-label')) {
        const h3 = el.querySelector('h3');
        if (h3) {
          if (!h3.id) h3.id = `${id}-auto-title`;
          el.setAttribute('aria-labelledby', h3.id);
        }
      }
      el.classList.remove('hidden');
      el.classList.add('flex');
      el.dataset.dirty = '0';
      el.dataset.dirtyWarned = '0';
      const card = el.querySelector(':scope > .surface-card');
      if (card) {
        card.style.transform = '';
        card.style.transition = '';
      }
      if (wasHidden) {
        const prevIdx = openModalStack.indexOf(id);
        if (prevIdx !== -1) openModalStack.splice(prevIdx, 1);
        openModalStack.push(id);
        try {
          history.pushState({ ...(history.state || {}), radarModal: id }, '');
        } catch (_) {}
        requestAnimationFrame(() => {
          if (el.classList.contains('hidden')) return;
          if (el.contains(document.activeElement) && document.activeElement !== document.body) return;
          const preferred = el.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]), textarea:not([disabled]), select:not([disabled])');
          const focusables = getModalFocusableElements(el);
          const target = (preferred && !preferred.closest('.hidden')) ? preferred : focusables[0];
          if (target && typeof target.focus === 'function') {
            try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
          }
        });
      }
      syncBodyModalScrollLock();
    }

    function closeModal(id, opts = {}) {
      const el = document.getElementById(id);
      if (!el) return;
      const wasOpen = !el.classList.contains('hidden');
      el.classList.add('hidden');
      el.classList.remove('flex');
      el.dataset.dirty = '0';
      el.dataset.dirtyWarned = '0';
      const idx = openModalStack.lastIndexOf(id);
      const wasTop = idx !== -1 && idx === openModalStack.length - 1;
      if (idx !== -1) openModalStack.splice(idx, 1);
      syncBodyModalScrollLock();
      const prevFocus = modalReturnFocusMap.get(id);
      modalReturnFocusMap.delete(id);
      if (wasOpen && openModalStack.length === 0 && prevFocus && document.contains(prevFocus)) {
        requestAnimationFrame(() => {
          try { prevFocus.focus({ preventScroll: true }); } catch (_) {}
        });
      }
      if (wasOpen && wasTop && !opts.fromPopState && !closingModalFromPopState) {
        try {
          if (history.state && history.state.radarModal === id) {
            closingModalFromPopState = true;
            history.back();
            setTimeout(() => { closingModalFromPopState = false; }, 120);
          }
        } catch (_) {}
      }
    }

    window.addEventListener('popstate', () => {
      if (closingModalFromPopState) {
        closingModalFromPopState = false;
        return;
      }
      if (openModalStack.length > 0) {
        const topId = openModalStack[openModalStack.length - 1];
        if (topId === 'modal-confirm') {
          closeConfirmDialog(false);
        } else {
          closeModal(topId, { fromPopState: true });
        }
      }
    });

    // Marca formulários de modais como alterados para proteger contra toque acidental fora da janela
    ['input', 'change'].forEach(evName => {
      document.addEventListener(evName, (ev) => {
        const target = ev.target;
        if (!target || !(target instanceof Element)) return;
        const modal = target.closest('.fixed.inset-0[id^="modal-"]');
        if (!modal || modal.classList.contains('hidden')) return;
        if (['modal-global-search', 'modal-notifications', 'modal-privacy', 'modal-settings', 'modal-confirm'].includes(modal.id)) return;
        modal.dataset.dirty = '1';
        modal.dataset.dirtyWarned = '0';
      }, true);
    });

    document.addEventListener('click', (ev) => {
      const target = ev.target;
      if (!target || !(target instanceof Element)) return;
      if (target.matches('.fixed.inset-0[id^="modal-"]') && target.dataset.dirty === '1' && target.dataset.dirtyWarned !== '1') {
        ev.stopPropagation();
        ev.preventDefault();
        target.dataset.dirtyWarned = '1';
        hapticTap(12);
        showToast('Alterações não salvas — toque fora de novo ou no ✕ para fechar.', 'warn', { duration: 2800 });
      }
    }, true);

    window.addEventListener('keydown', ev => {
      if (ev.key === 'Tab' && openModalStack.length > 0) {
        const topModal = document.getElementById(openModalStack[openModalStack.length - 1]);
        if (topModal && !topModal.classList.contains('hidden')) {
          const focusables = getModalFocusableElements(topModal);
          if (focusables.length > 0) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (ev.shiftKey && (document.activeElement === first || !topModal.contains(document.activeElement))) {
              ev.preventDefault();
              last.focus();
            } else if (!ev.shiftKey && document.activeElement === last) {
              ev.preventDefault();
              first.focus();
            }
          }
        }
        return;
      }
      if (ev.key !== 'Escape') return;
      const confirmEl = document.getElementById('modal-confirm');
      if (confirmEl && !confirmEl.classList.contains('hidden')) {
        ev.preventDefault();
        closeConfirmDialog(false);
        return;
      }
      if (openModalStack.length > 0) {
        ev.preventDefault();
        closeModal(openModalStack[openModalStack.length - 1]);
        return;
      }
      document.querySelectorAll('.fixed.inset-0[id^="modal-"]').forEach(el => {
        if (!el.classList.contains('hidden')) closeModal(el.id);
      });
    });

    /* =========================================================================
       2. REGRA SAGRADA DO TRIMESTRE E ESTADO DA APLICAÇÃO
       ========================================================================= */
    function makeDefaultStages() {
      return [
        { nota: 0, rec: 0, faltas: null, maxPoints: null, items: [] },
        { nota: 0, rec: 0, faltas: null, maxPoints: null, items: [] },
        { nota: 0, rec: 0, faltas: null, maxPoints: null, items: [] },
        { nota: 0, rec: 0, faltas: null, maxPoints: null, items: [] }
      ];
    }

    function getDefaultStageMaxPoints(stageIdx, stagesCount = 3, metaPts = 60) {
      const count = stagesCount === 4 ? 4 : 3;
      const smallScale = Number(metaPts) > 0 && Number(metaPts) <= 10;
      if (count === 4) return smallScale ? 2.5 : 25;
      const base = smallScale ? [3, 3.5, 3.5] : [30, 35, 35];
      return base[stageIdx] ?? (smallScale ? 3.5 : 35);
    }

    function isLegacyAvaStageItem(it) {
      if (!it || typeof it !== 'object') return false;
      if (it.source === 'ava' || it.avaItemId) return true;
      const id = String(it.id || '').trim().toLowerCase();
      if (/^(ava|moodle)[-_:]/.test(id)) return true;
      const sigla = normalizeText(it.sigla || '');
      if (sigla === 'ava' || sigla === 'moodle') return true;
      const tipo = normalizeText(it.tipo || '');
      if (
        tipo === 'ava' ||
        tipo === 'moodle' ||
        /^(assign|quiz|workshop|h5pactivity|lti|scorm|vpl|lesson|forum)$/.test(tipo) ||
        /\bvia\s*ava\b|\bava\b|\bmoodle\b/.test(tipo)
      ) return true;
      const data = normalizeText(it.data || '');
      if (data === 'ava' || data === 'moodle' || /\bvia\s*ava\b|\bava\b|\bmoodle\b/.test(data)) return true;
      const title = normalizeText(it.title || '');
      if (/\bvia\s*ava\b/.test(title)) return true;
      return false;
    }

    function normalizeStageItems(arr) {
      if (!Array.isArray(arr)) return [];
      return arr
        .filter(it => it && !isLegacyAvaStageItem(it))
        .slice(0, 40)
        .map(it => ({
          id: safeId(it?.id),
          sigla: String(it?.sigla || '').trim().slice(0, 24),
          title: String(it?.title || 'Avaliação').trim().slice(0, 140),
          tipo: String(it?.tipo || '').trim().slice(0, 60),
          data: String(it?.data || '').trim().slice(0, 30),
          max: parseNumOrNull(it?.max),
          peso: parseNumOrNull(it?.peso),
          nota: parseNumOrNull(it?.nota)
        }));
    }

    function normalizeSubjectMeta(m) {
      if (!m || typeof m !== 'object') return {};
      return {
        codigoDiario: m.codigoDiario ? String(m.codigoDiario).replace(/[^\w-]/g, '').slice(0, 24) : '',
        cargaHoraria: parseNumOrNull(m.cargaHoraria),
        aulasDadas: parseNumOrNull(m.aulasDadas),
        faltasTotal: parseNumOrNull(m.faltasTotal),
        freqPct: parseNumOrNull(m.freqPct),
        situacao: String(m.situacao || '').trim().slice(0, 60),
        professores: String(m.professores || '').trim().slice(0, 180),
        horarios: String(m.horarios || '').trim().slice(0, 180),
        anoLetivo: m.anoLetivo ? Number(m.anoLetivo) || null : null,
        periodoLetivo: m.periodoLetivo ? Number(m.periodoLetivo) || null : null,
        detailSyncedAt: String(m.detailSyncedAt || '').trim().slice(0, 40)
      };
    }

    function getPeriodName(idx, stagesCount) {
      const count = stagesCount || (state.config.stages === 4 ? 4 : 3);
      return count === 3 ? `${idx + 1}º Trim` : `${idx + 1}º Bim`;
    }

    /**
     * REGRA SAGRADA EXIGIDA:
     * - rec = 0 sempre por padrão (só muda se tiver feito recuperação).
     * - Se rec > nota do trimestre -> prevalece rec.
     * - Caso contrário -> prevalece nota do trimestre (nunca soma nota + rec).
     */
    function evaluateTrimester(stageObj) {
      const nota = Math.max(0, parseNumOrNull(stageObj?.nota) ?? 0);
      const rec = Math.max(0, parseRecZeroDefault(stageObj?.rec));
      const didRec = rec > 0;

      if (rec > nota) {
        return {
          effective: rec,
          nota,
          rec,
          didRec,
          usedRec: true,
          tooltip: `Nota Trimestre: ${formatNumBR(nota)} | Rec: ${formatNumBR(rec)} → Prevalece Rec (${formatNumBR(rec)})`
        };
      }
      return {
        effective: nota,
        nota,
        rec,
        didRec,
        usedRec: false,
        tooltip: didRec
          ? `Nota Trimestre: ${formatNumBR(nota)} | Rec: ${formatNumBR(rec)} → Prevalece Trimestre (${formatNumBR(nota)})`
          : `Nota Trimestre: ${formatNumBR(nota)} | Rec: 0 (não realizada)`
      };
    }

    /** Soma exclusivamente a nota prevalecente de cada trimestre ativo (T1 + T2 + T3) */
    function getSubjectTotal(subject) {
      const count = state.config.stages === 4 ? 4 : 3;
      let total = 0;
      for (let i = 0; i < count; i++) {
        total += evaluateTrimester(subject.stages[i]).effective;
      }
      return Math.round(total * 100) / 100;
    }

    const SCHEDULE_DAYS = [
      { id: 1, short: 'Seg', label: 'Segunda-feira' },
      { id: 2, short: 'Ter', label: 'Terça-feira' },
      { id: 3, short: 'Qua', label: 'Quarta-feira' },
      { id: 4, short: 'Qui', label: 'Quinta-feira' },
      { id: 5, short: 'Sex', label: 'Sexta-feira' },
      { id: 6, short: 'Sáb', label: 'Sábado' }
    ];

    const SCHEDULE_COLOR_KEYS = ['teal', 'sky', 'emerald', 'amber', 'violet', 'rose'];

    const SCHEDULE_COLOR_STYLES = {
      teal:    { dot: 'bg-teal-500',    badge: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',       ring: 'border-teal-500/35' },
      sky:     { dot: 'bg-sky-500',     badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',          ring: 'border-sky-500/35' },
      emerald: { dot: 'bg-emerald-500', badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', ring: 'border-emerald-500/35' },
      amber:   { dot: 'bg-amber-500',   badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',    ring: 'border-amber-500/35' },
      violet:  { dot: 'bg-violet-500',  badge: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', ring: 'border-violet-500/35' },
      rose:    { dot: 'bg-rose-500',    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',       ring: 'border-rose-500/35' }
    };

    function parseTimeToMinutes(hhmm) {
      if (hhmm === null || hhmm === undefined) return null;
      const m = String(hhmm).trim().match(/^(\d{1,2})[:h](\d{2})$/i);
      if (!m) return null;
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
      return h * 60 + min;
    }

    function minutesToHHMM(totalMins) {
      const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(Number(totalMins) || 0)));
      const h = Math.floor(clamped / 60);
      const m = clamped % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    function normalizeScheduleSlot(raw, remap = {}) {
      if (!raw || typeof raw !== 'object') return null;
      const dayNum = Number(raw.day);
      const day = Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 6 ? dayNum : 1;
      const startMins = parseTimeToMinutes(raw.start);
      if (startMins === null) return null;
      let endMins = parseTimeToMinutes(raw.end);
      if (endMins === null || endMins <= startMins) {
        endMins = Math.min(23 * 60 + 55, startMins + 100);
      }
      const subject = String(raw.subject || '').trim();
      if (!subject) return null;
      const color = SCHEDULE_COLOR_KEYS.includes(raw.color) ? raw.color : 'teal';
      const classType = ['teorica', 'pratica', 'ead'].includes(raw.classType) ? raw.classType : 'teorica';
      return {
        id: safeId(raw.id),
        day,
        start: minutesToHHMM(startMins),
        end: minutesToHHMM(endMins),
        subject,
        subjectId: raw.subjectId ? (remap[String(raw.subjectId)] || safeId(raw.subjectId)) : '',
        room: String(raw.room || '').trim(),
        teacher: String(raw.teacher || '').trim(),
        classType,
        color,
        source: raw.source === 'suap' ? 'suap' : 'manual',
        suapSpec: String(raw.suapSpec || '').trim().slice(0, 24),
        lastAbsenceMarkedISO: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.lastAbsenceMarkedISO || '')) ? String(raw.lastAbsenceMarkedISO) : '',
        lastAbsencePeriods: Math.max(0, Math.min(8, Math.round(Number(raw.lastAbsencePeriods) || 0)))
      };
    }

    function sortScheduleSlots(slots) {
      return (Array.isArray(slots) ? slots.slice() : []).sort((a, b) => {
        if (a.day !== b.day) return a.day - b.day;
        const sa = parseTimeToMinutes(a.start) ?? 0;
        const sb = parseTimeToMinutes(b.start) ?? 0;
        if (sa !== sb) return sa - sb;
        const ea = parseTimeToMinutes(a.end) ?? 0;
        const eb = parseTimeToMinutes(b.end) ?? 0;
        if (ea !== eb) return ea - eb;
        return String(a.subject || '').localeCompare(String(b.subject || ''), 'pt-BR');
      });
    }

    function detectScheduleOverlaps(daySlots) {
      const sorted = sortScheduleSlots(daySlots);
      const overlapping = new Set();
      for (let i = 0; i < sorted.length; i++) {
        const aStart = parseTimeToMinutes(sorted[i].start);
        const aEnd = parseTimeToMinutes(sorted[i].end);
        if (aStart === null || aEnd === null) continue;
        for (let j = i + 1; j < sorted.length; j++) {
          const bStart = parseTimeToMinutes(sorted[j].start);
          const bEnd = parseTimeToMinutes(sorted[j].end);
          if (bStart === null || bEnd === null) continue;
          if (aStart < bEnd && bStart < aEnd) {
            overlapping.add(sorted[i].id);
            overlapping.add(sorted[j].id);
          }
        }
      }
      return overlapping;
    }

    function formatDurationBR(mins) {
      const m = Math.max(0, Math.round(Number(mins) || 0));
      if (m < 60) return `${m} min`;
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem > 0 ? `${h}h ${rem}min` : `${h}h`;
    }

    function getScheduleLiveStatus(slots, nowDate = new Date()) {
      const sorted = sortScheduleSlots(slots);
      if (!sorted.length) {
        return { mode: 'empty', current: null, next: null, minutesLeft: 0, minutesUntil: 0, progressPct: 0, nextDayDiff: 0 };
      }
      const jsDay = nowDate.getDay(); // 0=Dom, 1=Seg .. 6=Sáb
      const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();

      if (jsDay >= 1 && jsDay <= 6) {
        const todaySlots = sorted.filter(s => s.day === jsDay);
        let current = null;
        let nextToday = null;
        for (const sl of todaySlots) {
          const st = parseTimeToMinutes(sl.start);
          const en = parseTimeToMinutes(sl.end);
          if (st === null || en === null) continue;
          if (!current && st <= nowMins && nowMins < en) {
            current = sl;
          } else if (!nextToday && st > nowMins) {
            nextToday = sl;
          }
        }
        if (current) {
          const st = parseTimeToMinutes(current.start);
          const en = parseTimeToMinutes(current.end);
          const dur = Math.max(1, en - st);
          const elapsed = Math.max(0, Math.min(dur, nowMins - st));
          return {
            mode: 'ongoing',
            current,
            next: nextToday,
            minutesLeft: Math.max(1, en - nowMins),
            minutesUntil: nextToday ? Math.max(0, parseTimeToMinutes(nextToday.start) - nowMins) : 0,
            progressPct: Math.max(2, Math.min(100, Math.round((elapsed / dur) * 100))),
            nextDayDiff: 0
          };
        }
        if (nextToday) {
          return {
            mode: 'upcoming_today',
            current: null,
            next: nextToday,
            minutesLeft: 0,
            minutesUntil: Math.max(1, parseTimeToMinutes(nextToday.start) - nowMins),
            progressPct: 0,
            nextDayDiff: 0
          };
        }
      }

      for (let offset = 1; offset <= 7; offset++) {
        const candJsDay = (jsDay + offset) % 7;
        if (candJsDay === 0) continue;
        const daySlots = sorted.filter(s => s.day === candJsDay);
        if (daySlots.length) {
          return {
            mode: 'next_week',
            current: null,
            next: daySlots[0],
            minutesLeft: 0,
            minutesUntil: 0,
            progressPct: 0,
            nextDayDiff: offset
          };
        }
      }

      return { mode: 'empty', current: null, next: null, minutesLeft: 0, minutesUntil: 0, progressPct: 0, nextDayDiff: 0 };
    }

    // Tabelas oficiais de horários por campus do IFMG (em minutos a partir de 00:00, aulas de 50 min)
    const SUAP_BELL_PRESETS = {
      ifmg_betim: {
        label: 'IFMG Betim (07:20 · 13:15 · 19:00)',
        shortLabel: 'IFMG Betim',
        duration: 50,
        // 1M 07:20, 2M 08:10, 3M 09:00 [Int. 09:50–10:05], 4M 10:05, 5M 10:55, 6M 11:45, 7M 12:35
        M: [440, 490, 540, 605, 655, 705, 755],
        // 1T 13:15, 2T 14:05, 3T 14:55 [Int. 15:45–16:00], 4T 16:00, 5T 16:50, 6T 17:40, 7T 18:00
        V: [795, 845, 895, 960, 1010, 1060, 1080],
        T: [795, 845, 895, 960, 1010, 1060, 1080],
        // 1N 19:00, 2N 19:50 [Int. 20:40–21:00], 3N 21:00, 4N 21:50, 5N 22:40
        N: [1140, 1190, 1260, 1310, 1360]
      },
      ifmg_0700: {
        label: 'IFMG 07:00 (07:00 · 13:00 · 19:00)',
        shortLabel: 'IFMG 07:00',
        duration: 50,
        // 1M 07:00, 2M 07:50, 3M 08:40 [Int. 09:30–09:50], 4M 09:50, 5M 10:40, 6M 11:30
        M: [420, 470, 520, 590, 640, 690, 740],
        // 1T 13:00, 2T 13:50, 3T 14:40 [Int. 15:30–15:50], 4T 15:50, 5T 16:40, 6T 17:30
        V: [780, 830, 880, 950, 1000, 1050, 1100],
        T: [780, 830, 880, 950, 1000, 1050, 1100],
        N: [1140, 1190, 1260, 1310, 1360]
      },
      ifmg_0710: {
        label: 'IFMG 07:10 (07:10 · 13:10 · 18:50)',
        shortLabel: 'IFMG 07:10',
        duration: 50,
        M: [430, 480, 530, 595, 645, 695, 745],
        V: [790, 840, 890, 955, 1005, 1055, 1105],
        T: [790, 840, 890, 955, 1005, 1055, 1105],
        N: [1130, 1180, 1245, 1295, 1345]
      },
      ifmg_0730: {
        label: 'Grade 07:30 (07:30 · 13:30 · 19:00)',
        shortLabel: 'Grade 07:30',
        duration: 50,
        M: [450, 500, 570, 620, 670, 720, 770],
        V: [810, 860, 930, 980, 1030, 1080, 1130],
        T: [810, 860, 930, 980, 1030, 1080, 1130],
        N: [1140, 1190, 1250, 1300, 1350]
      }
    };

    function getActiveBellPresetKey(cfg) {
      const c = cfg || (typeof state !== 'undefined' && state ? state.config : null) || {};
      return SUAP_BELL_PRESETS[c.bellPreset] ? c.bellPreset : 'ifmg_betim';
    }

    function getActiveBellPreset(cfg) {
      return SUAP_BELL_PRESETS[getActiveBellPresetKey(cfg)] || SUAP_BELL_PRESETS.ifmg_betim;
    }

    function mapSuapShiftValue(val) {
      if (val === null || val === undefined || val === '') return null;
      const s = String(val).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (s === 'm' || s.startsWith('mat') || s.startsWith('manh')) return 'M';
      if (s === 'v' || s === 't' || s.startsWith('vesp') || s.startsWith('tard')) return 'V';
      if (s === 'n' || s.startsWith('not') || s.startsWith('noit')) return 'N';
      return null;
    }

    function expandSuapShiftPeriods(shiftKey, periodDigits, presetOverride = null) {
      const preset = presetOverride || getActiveBellPreset();
      const normShift = shiftKey === 'T' ? 'V' : shiftKey;
      const table = preset[normShift] || preset[shiftKey];
      const dur = Number(preset.duration) || 50;
      if (!table) return [];
      const idxs = [...new Set(
        String(periodDigits || '')
          .replace(/[^1-7]/g, '')
          .split('')
          .map(c => Number(c) - 1)
          .filter(i => i >= 0 && i < table.length)
      )].sort((a, b) => a - b);
      if (!idxs.length) return [];
      // Só une aulas consecutivas se NÃO houver intervalo/recreio (> 5 min) entre elas
      const blocks = [];
      let curBlock = [idxs[0]];
      for (let k = 1; k < idxs.length; k++) {
        const prevEnd = table[idxs[k - 1]] + dur;
        const nextStart = table[idxs[k]];
        if (idxs[k] === idxs[k - 1] + 1 && Math.abs(nextStart - prevEnd) <= 5) {
          curBlock.push(idxs[k]);
        } else {
          blocks.push(curBlock);
          curBlock = [idxs[k]];
        }
      }
      blocks.push(curBlock);
      return blocks.map(blk => ({
        startMins: table[blk[0]],
        endMins: table[blk[blk.length - 1]] + dur,
        suapSpec: `${normShift}:${blk.map(i => i + 1).join('')}`
      }));
    }

    function inferSuapSpecFromSlotTimes(startMins, endMins, presetObj) {
      if (startMins === null || endMins === null || !presetObj) return null;
      const dur = Number(presetObj.duration) || 50;
      for (const sh of ['M', 'V', 'N']) {
        const table = presetObj[sh];
        if (!Array.isArray(table)) continue;
        let firstIdx = -1;
        let lastIdx = -1;
        for (let i = 0; i < table.length; i++) {
          if (Math.abs(table[i] - startMins) <= 3) firstIdx = i;
          if (Math.abs((table[i] + dur) - endMins) <= 3) lastIdx = i;
        }
        if (firstIdx >= 0 && lastIdx >= firstIdx) {
          const digits = [];
          for (let i = firstIdx; i <= lastIdx; i++) digits.push(i + 1);
          return { shift: sh, digits: digits.join('') };
        }
      }
      return null;
    }

    function remapScheduleSlotsToPreset(slots, fromPresetKey, toPresetKey) {
      if (!Array.isArray(slots) || !slots.length) return [];
      const fromPreset = SUAP_BELL_PRESETS[fromPresetKey] || SUAP_BELL_PRESETS.ifmg_0730;
      const toPreset = SUAP_BELL_PRESETS[toPresetKey] || SUAP_BELL_PRESETS.ifmg_betim;
      const remapped = [];

      for (const sl of slots) {
        if (!sl || typeof sl !== 'object') continue;
        let spec = null;
        if (sl.suapSpec && /^[MVTN]:[1-7]+$/i.test(sl.suapSpec)) {
          const [sh, dg] = sl.suapSpec.toUpperCase().split(':');
          spec = { shift: sh === 'T' ? 'V' : sh, digits: dg };
        } else {
          const st = parseTimeToMinutes(sl.start);
          const en = parseTimeToMinutes(sl.end);
          spec = inferSuapSpecFromSlotTimes(st, en, fromPreset);
          if (!spec && fromPresetKey !== 'ifmg_0730') {
            spec = inferSuapSpecFromSlotTimes(st, en, SUAP_BELL_PRESETS.ifmg_0730);
          }
        }
        if (spec) {
          const blocks = expandSuapShiftPeriods(spec.shift, spec.digits, toPreset);
          if (blocks.length) {
            blocks.forEach((blk, bIdx) => {
              remapped.push(Object.assign({}, sl, {
                id: bIdx === 0 ? safeId(sl.id) : safeId(),
                start: minutesToHHMM(blk.startMins),
                end: minutesToHHMM(blk.endMins),
                suapSpec: blk.suapSpec
              }));
            });
            continue;
          }
        }
        remapped.push(Object.assign({}, sl));
      }
      const normFn = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
      return sortScheduleSlots(mergeContiguousScheduleSlots(dedupeScheduleRawSlots(remapped, normFn)));
    }

    function parseSuapScheduleText(rawText) {
      const text = String(rawText || '').replace(/\r/g, '');
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const DAY_REGEX = /^(segunda(?:[\s-]*feira)?|seg\.?|ter[cç]a(?:[\s-]*feira)?|ter\.?|quarta(?:[\s-]*feira)?|qua\.?|quinta(?:[\s-]*feira)?|qui\.?|sexta(?:[\s-]*feira)?|sex\.?|s[aá]bado|s[aá]b\.?|[2-7][º°ªa](?:[\s-]*feira)?)/i;
      const COMPACT_CODE_RE = /(?<![A-Za-z0-9])([2-7]+)\s*([MTVN])\s*([1-7]+)(?![A-Za-z0-9])/gi;

      function mapDayWord(word) {
        return mapSuapDayValue(word);
      }

      function splitSubjectRoomTeacher(rawInfo) {
        const cleaned = String(rawInfo || '').replace(/^[-–—:|•,;/\s]+/, '').replace(/[-–—:|•,;/\s]+$/, '').trim();
        if (!cleaned) return { subject: '', room: '', teacher: '' };
        let parts = cleaned.split(/\s*\|\s*/).map(p => p.trim()).filter(Boolean);
        let subject = parts[0] || '';
        let room = parts[1] || '';
        let teacher = parts[2] || '';
        if (parts.length === 1) {
          const dashSplit = cleaned.split(/\s+[-–—]\s+/);
          if (dashSplit.length >= 2) {
            subject = dashSplit[0].trim();
            const tail = dashSplit.slice(1).join(' - ').trim();
            if (/^(prof\.?|dr\.?|me\.?)/i.test(tail)) teacher = tail;
            else room = tail;
          } else {
            const roomMatch = cleaned.match(/\b((?:sala|lab(?:orat[oó]rio)?|bloco|audit[oó]rio)\s*[^\n,;]*)$/i);
            if (roomMatch && roomMatch.index > 2) {
              room = roomMatch[1].trim();
              subject = cleaned.slice(0, roomMatch.index).replace(/[-–—,|(\s]+$/, '').trim();
            }
          }
        }
        return { subject, room, teacher };
      }

      const results = [];
      const seen = new Set();
      const subjectColors = new Map();
      let currentDayContext = null;

      function colorForSubject(name) {
        const key = String(name || '').toLowerCase();
        if (!subjectColors.has(key)) {
          subjectColors.set(key, SCHEDULE_COLOR_KEYS[subjectColors.size % SCHEDULE_COLOR_KEYS.length]);
        }
        return subjectColors.get(key);
      }

      function pushSlot(day, startMins, endMins, info, suapSpec = '') {
        if (!day || startMins === null || !info.subject) return;
        const start = minutesToHHMM(startMins);
        const end = minutesToHHMM(endMins > startMins ? endMins : startMins + 100);
        const sig = `${day}|${start}|${end}|${info.subject.toLowerCase()}`;
        if (seen.has(sig)) return;
        seen.add(sig);
        results.push({
          id: safeId(),
          day,
          start,
          end,
          subject: info.subject,
          subjectId: '',
          room: info.room || '',
          teacher: info.teacher || '',
          color: colorForSubject(info.subject),
          suapSpec: String(suapSpec || '')
        });
      }

      for (const line of lines) {
        // 1) Cabeçalho de dia isolado (ex.: "Segunda-feira:", "2ª-feira:")
        const headerOnly = line.match(new RegExp(DAY_REGEX.source + '\\s*:?$', 'i'));
        if (headerOnly) {
          currentDayContext = mapDayWord(headerOnly[1]);
          continue;
        }

        // 2) Código compacto SUAP/SIGAA (ex.: "2M12", "2V12", "24V34", "3T34", "3N12", "2V12 / 4V34")
        const suapMatches = [...line.matchAll(COMPACT_CODE_RE)];
        if (suapMatches.length) {
          const rest = line
            .replace(COMPACT_CODE_RE, ' ')
            .replace(/^\s*[/,;]+\s*/g, ' ')
            .replace(/\s+[/,;]+\s+/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
          const info = splitSubjectRoomTeacher(rest);
          if (info.subject) {
            for (const m of suapMatches) {
              const daysStr = m[1];
              const shift = m[2].toUpperCase();
              const blocks = expandSuapShiftPeriods(shift, m[3]);
              for (const dChar of daysStr) {
                const day = Number(dChar) - 1; // 2=Seg(1) .. 7=Sáb(6)
                if (day >= 1 && day <= 6) {
                  for (const blk of blocks) pushSlot(day, blk.startMins, blk.endMins, info, blk.suapSpec);
                }
              }
            }
            continue;
          }
        }

        // 3) Formato natural: "[Dia] 07:30 - 09:10 Disciplina | Sala" (aceita vários horários na mesma linha)
        let working = line;
        let day = null;
        const dayPrefix = working.match(DAY_REGEX);
        if (dayPrefix) {
          day = mapDayWord(dayPrefix[1]);
          currentDayContext = day;
          working = working.slice(dayPrefix[0].length).replace(/^[\s,:;-]+/, '');
        } else {
          day = currentDayContext;
        }

        const timeRanges = [...working.matchAll(/(\d{1,2}[:h]\d{2})\s*(?:[-–—aà]|as|às)\s*(\d{1,2}[:h]\d{2})/gi)];
        if (day && timeRanges.length) {
          const rest = working
            .replace(/(\d{1,2}[:h]\d{2})\s*(?:[-–—aà]|as|às)\s*(\d{1,2}[:h]\d{2})/gi, ' ')
            .replace(/\b(?:e|ou|manh[ãa]|tarde|vespertino|matutino|noturno|noite)\b/gi, ' ')
            .replace(/[()]/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
          const info = splitSubjectRoomTeacher(rest);
          if (info.subject) {
            for (const tr of timeRanges) {
              const startMins = parseTimeToMinutes(tr[1]);
              const endMins = parseTimeToMinutes(tr[2]);
              pushSlot(day, startMins, endMins, info);
            }
          }
        }
      }

      return sortScheduleSlots(results);
    }

    function mapSuapDayValue(val) {
      if (val === null || val === undefined || val === '') return null;
      if (typeof val === 'number' && Number.isInteger(val)) {
        // No SUAP, 2=Segunda .. 7=Sábado; se vier 1 (ISO Segunda), também aceita
        if (val >= 2 && val <= 7) return val - 1;
        if (val === 1) return 1;
        return null;
      }
      const s = String(val).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const numMatch = s.match(/^([2-7])(?:[º°ªa])?(?:[\s-]*feira)?$/);
      if (numMatch) return Number(numMatch[1]) - 1;
      const numPrefix = s.match(/^([2-7])[º°ªa](?:[\s-]*feira)?(?:\s|$)/);
      if (numPrefix) return Number(numPrefix[1]) - 1;
      if (s.startsWith('seg')) return 1;
      if (s.startsWith('ter')) return 2;
      if (s.startsWith('qua')) return 3;
      if (s.startsWith('qui')) return 4;
      if (s.startsWith('sex')) return 5;
      if (s.startsWith('sab')) return 6;
      return null;
    }

    function mergeContiguousScheduleSlots(slots) {
      const sorted = sortScheduleSlots(slots);
      const merged = [];
      for (const cur of sorted) {
        const prev = merged[merged.length - 1];
        if (
          prev &&
          prev.day === cur.day &&
          prev.subject.toLowerCase() === cur.subject.toLowerCase() &&
          (prev.room || '').toLowerCase() === (cur.room || '').toLowerCase()
        ) {
          const prevEnd = parseTimeToMinutes(prev.end);
          const curStart = parseTimeToMinutes(cur.start);
          const curEnd = parseTimeToMinutes(cur.end);
          if (prevEnd !== null && curStart !== null && curEnd !== null && curStart >= prevEnd && (curStart - prevEnd) <= 5) {
            prev.end = minutesToHHMM(Math.max(prevEnd, curEnd));
            if (!prev.teacher && cur.teacher) prev.teacher = cur.teacher;
            if (!prev.subjectId && cur.subjectId) prev.subjectId = cur.subjectId;
            if (prev.suapSpec && cur.suapSpec && prev.suapSpec.split(':')[0] === cur.suapSpec.split(':')[0]) {
              const sh = prev.suapSpec.split(':')[0];
              const mergedDigits = [...new Set((prev.suapSpec.split(':')[1] + cur.suapSpec.split(':')[1]).split(''))].sort().join('');
              prev.suapSpec = `${sh}:${mergedDigits}`;
            }
            continue;
          }
        }
        merged.push(Object.assign({}, cur));
      }
      return merged;
    }

    function parseSuapScheduleField(fieldVal, defaults = {}) {
      const out = [];
      const baseSubject = String(defaults.subject || '').trim();
      const baseSubjectId = String(defaults.subjectId || '');
      const baseRoom = String(defaults.room || '').trim();
      const baseTeacher = String(defaults.teacher || '').trim();
      const baseColor = SCHEDULE_COLOR_KEYS.includes(defaults.color) ? defaults.color : 'teal';
      const defaultShift = mapSuapShiftValue(defaults.shift) || null;
      const COMPACT_CODE_RE = /(?<![A-Za-z0-9])([2-7]+)\s*([MTVN])\s*([1-7]+)(?![A-Za-z0-9])/gi;
      const DAY_TOKEN_RE = /(?:^|[\s(,;:/|-])(segunda(?:[\s-]*feira)?|seg\.?|ter[cç]a(?:[\s-]*feira)?|ter\.?|quarta(?:[\s-]*feira)?|qua\.?|quinta(?:[\s-]*feira)?|qui\.?|sexta(?:[\s-]*feira)?|sex\.?|s[aá]bado|s[aá]b\.?|[2-7][º°ªa](?:[\s-]*feira)?)(?=[\s):,;./|-]|$)/i;

      function pushItem(day, startMins, endMins, override = {}) {
        const subject = String(override.subject || baseSubject).trim();
        if (!day || day < 1 || day > 6 || startMins === null || !subject) return;
        const end = endMins !== null && endMins > startMins ? endMins : Math.min(23 * 60 + 55, startMins + 50);
        out.push({
          id: safeId(),
          day,
          start: minutesToHHMM(startMins),
          end: minutesToHHMM(end),
          subject,
          subjectId: String(override.subjectId || baseSubjectId),
          room: String(override.room || baseRoom).trim(),
          teacher: String(override.teacher || baseTeacher).trim(),
          color: override.color || baseColor,
          source: 'suap',
          suapSpec: String(override.suapSpec || '')
        });
      }

      function pickObjName(val) {
        if (!val) return '';
        if (typeof val === 'string') return val;
        if (typeof val === 'object') return val.descricao || val.nome || val.sigla || '';
        return '';
      }

      if (Array.isArray(fieldVal)) {
        for (const item of fieldVal) {
          if (!item) continue;
          if (typeof item === 'string') {
            out.push(...parseSuapScheduleField(item, defaults));
            continue;
          }
          if (typeof item === 'object') {
            const itemSubject = pickObjName(item.disciplina) || pickObjName(item.componente_curricular) || pickObjName(item.componente) || pickObjName(item.descricao) || pickObjName(item.nome) || baseSubject;
            const itemRoom = pickObjName(item.sala) || pickObjName(item.local) || pickObjName(item.local_de_aula) || baseRoom;
            const itemTeacher = pickObjName(item.professor) || pickObjName(item.docente) || baseTeacher;
            const itemShift = mapSuapShiftValue(item.turno ?? item.periodo_turno ?? item.sigla_turno) || defaultShift;
            const itemDefaults = {
              subject: itemSubject,
              subjectId: baseSubjectId,
              room: itemRoom,
              teacher: itemTeacher,
              color: baseColor,
              shift: itemShift
            };

            const rawCode = String(item.horario_codigo || item.codigo || item.sigla_horario || item.horario || '').trim();
            if (rawCode && new RegExp(COMPACT_CODE_RE.source, 'i').test(rawCode)) {
              out.push(...parseSuapScheduleField(rawCode, itemDefaults));
              continue;
            }

            const day = mapSuapDayValue(item.dia_semana ?? item.dia ?? item.weekday ?? item.dia_da_semana);
            let st = parseTimeToMinutes(item.hora_inicio ?? item.horario_inicio ?? item.inicio ?? item.start);
            let en = parseTimeToMinutes(item.hora_fim ?? item.horario_fim ?? item.fim ?? item.termino ?? item.end);
            const rangeStr = String(item.horario || item.horarios || item.faixa || item.descricao_horario || '');

            if (day && st !== null) {
              pushItem(day, st, en, itemDefaults);
              continue;
            }
            if (day && rangeStr) {
              const rangeMatches = [...rangeStr.matchAll(/(\d{1,2}[:h]\d{2})\s*(?:[-–—aà]|as|às)\s*(\d{1,2}[:h]\d{2})/gi)];
              if (rangeMatches.length) {
                for (const rm of rangeMatches) {
                  pushItem(day, parseTimeToMinutes(rm[1]), parseTimeToMinutes(rm[2]), itemDefaults);
                }
                continue;
              }
            }
            // Suporte a objetos estruturados com turno ("Vespertino"/"V"/"T") + numero/aula/aulas/ordem
            const rawPeriods = item.aulas ?? item.horarios_aula ?? item.tempos ?? item.aula ?? item.numero ?? item.ordem;
            if (day && itemShift && rawPeriods !== undefined && rawPeriods !== null && rawPeriods !== '') {
              const digits = Array.isArray(rawPeriods) ? rawPeriods.map(x => String(x)).join('') : String(rawPeriods);
              const blocks = expandSuapShiftPeriods(itemShift, digits);
              for (const blk of blocks) {
                pushItem(day, blk.startMins, blk.endMins, Object.assign({}, itemDefaults, { suapSpec: blk.suapSpec }));
              }
              continue;
            }
            // Se o objeto tiver um campo textual completo (ex.: item.horarios_de_aula)
            const nestedStr = item.horarios_de_aula ?? item.horario_de_aula ?? item.horario;
            if (nestedStr && typeof nestedStr === 'string') {
              out.push(...parseSuapScheduleField(nestedStr, itemDefaults));
            }
          }
        }
        return out;
      }

      if (fieldVal && typeof fieldVal === 'object') {
        return parseSuapScheduleField([fieldVal], defaults);
      }

      const str = String(fieldVal || '').trim();
      if (!str) return out;

      // Se vier JSON serializado (ex.: salvo em meta.horarios)
      if ((str.startsWith('[') && str.endsWith(']')) || (str.startsWith('{') && str.endsWith('}'))) {
        try {
          const parsedJson = JSON.parse(str);
          return parseSuapScheduleField(parsedJson, defaults);
        } catch (e) { /* segue como texto */ }
      }

      // Divide múltiplos trechos preservando contexto do dia da semana e do turno entre vírgulas/barras
      const chunks = str.split(/[\/;\n,]+/).map(c => c.trim()).filter(Boolean);
      let lastDay = null;
      let lastShift = defaultShift;

      for (const chunk of chunks) {
        // 1) Códigos compactos SUAP (ex.: "2M12", "2V12", "24V34", "3T12", "5N12", "2 V 12")
        const suapCodes = [...chunk.matchAll(COMPACT_CODE_RE)];
        if (suapCodes.length) {
          for (const m of suapCodes) {
            const daysStr = m[1];
            const shift = m[2].toUpperCase();
            lastShift = shift === 'T' ? 'V' : shift;
            const blocks = expandSuapShiftPeriods(shift, m[3]);
            for (const dChar of daysStr) {
              const day = Number(dChar) - 1;
              if (day < 1 || day > 6) continue;
              lastDay = day;
              for (const blk of blocks) {
                pushItem(day, blk.startMins, blk.endMins, { suapSpec: blk.suapSpec });
              }
            }
          }
          continue;
        }

        // 2) Formato textual do SUAP:
        //    "Segunda (07:20 - 09:00)", "Segunda: 07:20-09:00, 13:15-14:55",
        //    "2ª-feira 13:15 às 14:55", "Ter. 13h15 - 14h55", "Segunda: 1M, 2M, 3M"
        const dayMatch = chunk.match(DAY_TOKEN_RE);
        if (dayMatch) {
          const mapped = mapSuapDayValue(dayMatch[1]);
          if (mapped) lastDay = mapped;
        }
        const activeDay = dayMatch ? mapSuapDayValue(dayMatch[1]) : lastDay;
        const timeMatches = [...chunk.matchAll(/(\d{1,2}[:h]\d{2})\s*(?:[-–—aà]|as|às)\s*(\d{1,2}[:h]\d{2})/gi)];
        if (activeDay && timeMatches.length) {
          for (const tm of timeMatches) {
            const st = parseTimeToMinutes(tm[1]);
            const en = parseTimeToMinutes(tm[2]);
            if (st !== null) pushItem(activeDay, st, en);
          }
          continue;
        }

        // 3) Formato IFMG invertido após dia da semana (ex.: "Segunda: 1M, 2M, 3M" ou "Terça 1T 2T") ou turno por extenso
        if (activeDay) {
          const invCodes = [...chunk.matchAll(/\b([1-7])\s*([MTVN])\b/gi)];
          if (invCodes.length) {
            const byShift = {};
            invCodes.forEach(ic => {
              const sh = ic[2].toUpperCase() === 'T' ? 'V' : ic[2].toUpperCase();
              lastShift = sh;
              byShift[sh] = (byShift[sh] || '') + ic[1];
            });
            Object.entries(byShift).forEach(([sh, dg]) => {
              const blocks = expandSuapShiftPeriods(sh, dg);
              for (const blk of blocks) pushItem(activeDay, blk.startMins, blk.endMins, { suapSpec: blk.suapSpec });
            });
            continue;
          }
          const shiftWordMatch = chunk.match(/\b(matutino|manh[ãa]|vespertino|tarde|noturno|noite)\b/i);
          if (shiftWordMatch) {
            lastShift = mapSuapShiftValue(shiftWordMatch[1]) || lastShift;
            const tail = chunk.slice(shiftWordMatch.index + shiftWordMatch[0].length);
            const digits = tail.replace(/[^1-7]/g, '');
            if (lastShift && digits) {
              const blocks = expandSuapShiftPeriods(lastShift, digits);
              for (const blk of blocks) pushItem(activeDay, blk.startMins, blk.endMins, { suapSpec: blk.suapSpec });
            }
          } else if (lastShift && /^[1-7\sº°ªe-]+$/i.test(chunk)) {
            const digits = chunk.replace(/[^1-7]/g, '');
            if (digits) {
              const blocks = expandSuapShiftPeriods(lastShift, digits);
              for (const blk of blocks) pushItem(activeDay, blk.startMins, blk.endMins, { suapSpec: blk.suapSpec });
            }
          }
        }
      }
      return out;
    }

    function extractScheduleFromSuapPayload(payload, subjects = [], extraOpts = {}) {
      if (!payload || typeof payload !== 'object') return [];
      const cleanNameFn = s => {
        const base = typeof cleanIfmgDisciplineName === 'function'
          ? cleanIfmgDisciplineName(s)
          : String(s || '');
        return String(base || '').replace(/^[-–—:•\s]+/, '').trim();
      };
      const normName = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
      const pickText = v => {
        if (!v) return '';
        if (typeof v === 'string') return v;
        if (typeof v === 'object') return v.descricao || v.nome || v.sigla || '';
        return '';
      };

      function matchSubjectId(diarioId, discName) {
        if (!Array.isArray(subjects) || !subjects.length) return '';
        if (diarioId) {
          const byCode = subjects.find(s => String(s.meta?.codigoDiario || '') === String(diarioId));
          if (byCode) return byCode.id;
        }
        const n = normName(discName);
        if (!n) return '';
        const exact = subjects.find(s => normName(s.name) === n);
        if (exact) return exact.id;
        const partial = subjects.find(s => {
          const sn = normName(s.name);
          return n.length >= 4 && (sn.includes(n) || n.includes(sn));
        });
        return partial ? partial.id : '';
      }

      function extractRoom(obj) {
        if (!obj || typeof obj !== 'object') return '';
        if (Array.isArray(obj.locais_de_aula) && obj.locais_de_aula.length) {
          return obj.locais_de_aula
            .map(l => (typeof l === 'string' ? l : (l.nome || l.descricao || l.sala || '')))
            .filter(Boolean)
            .join(', ')
            .slice(0, 80);
        }
        return String(pickText(obj.local_de_aula) || pickText(obj.sala) || pickText(obj.local) || pickText(obj.ambiente) || '').trim().slice(0, 80);
      }

      function extractTeacher(obj) {
        if (!obj || typeof obj !== 'object') return '';
        if (Array.isArray(obj.professores) && obj.professores.length) {
          return obj.professores
            .map(p => (typeof p === 'string' ? p : (p.nome || p.nome_usual || '')))
            .filter(Boolean)
            .slice(0, 2)
            .join(', ')
            .slice(0, 80);
        }
        return String(pickText(obj.professor) || pickText(obj.docente) || '').trim().slice(0, 80);
      }

      const subjectColors = extraOpts._subjectColors || new Map();
      const inheritedShift = mapSuapShiftValue(extraOpts.shift) || null;
      function colorFor(name) {
        const k = normName(name) || 'x';
        if (!subjectColors.has(k)) {
          subjectColors.set(k, SCHEDULE_COLOR_KEYS[subjectColors.size % SCHEDULE_COLOR_KEYS.length]);
        }
        return subjectColors.get(k);
      }

      const rawSlots = [];

      // Caso 0: Objeto agrupado por turno ({ matutino: [...], vespertino: [...], noturno: [...] }) ou { turnos: [...] }
      if (!Array.isArray(payload)) {
        const shiftEntries = Object.entries(payload).filter(([k, v]) => mapSuapShiftValue(k) !== null && v && typeof v === 'object');
        if (shiftEntries.length) {
          for (const [k, subPayload] of shiftEntries) {
            rawSlots.push(...extractScheduleFromSuapPayload(subPayload, subjects, {
              shift: mapSuapShiftValue(k),
              _subjectColors: subjectColors
            }));
          }
          return mergeContiguousScheduleSlots(dedupeScheduleRawSlots(rawSlots, normName));
        }
        if (Array.isArray(payload.turnos) && payload.turnos.length) {
          for (const tObj of payload.turnos) {
            if (!tObj || typeof tObj !== 'object') continue;
            const sh = mapSuapShiftValue(tObj.turno || tObj.nome || tObj.sigla || tObj.descricao);
            const inner = tObj.horarios || tObj.aulas || tObj.dias || tObj.grade || tObj;
            rawSlots.push(...extractScheduleFromSuapPayload(inner, subjects, {
              shift: sh,
              _subjectColors: subjectColors
            }));
          }
          if (rawSlots.length) {
            return mergeContiguousScheduleSlots(dedupeScheduleRawSlots(rawSlots, normName));
          }
        }
      }

      // Caso 1: Objeto agrupado por dia da semana ({ segunda: [...], terca: [...] })
      if (!Array.isArray(payload)) {
        const dayEntries = Object.entries(payload).filter(([k, v]) => mapSuapDayValue(k) !== null && Array.isArray(v));
        if (dayEntries.length) {
          for (const [k, arr] of dayEntries) {
            const day = mapSuapDayValue(k);
            for (const item of arr) {
              if (!item || typeof item !== 'object') continue;
              const subjRaw = pickText(item.disciplina) || pickText(item.componente_curricular) || pickText(item.componente) || pickText(item.descricao) || pickText(item.nome);
              const subject = cleanNameFn(subjRaw);
              if (!subject) continue;
              const parsed = parseSuapScheduleField([Object.assign({}, item, { dia_semana: day + 1 })], {
                subject,
                subjectId: matchSubjectId(item.codigo_diario || item.diario || item.id, subject),
                room: extractRoom(item),
                teacher: extractTeacher(item),
                color: colorFor(subject),
                shift: mapSuapShiftValue(item.turno) || inheritedShift
              });
              rawSlots.push(...parsed);
            }
          }
          return mergeContiguousScheduleSlots(dedupeScheduleRawSlots(rawSlots, normName));
        }
      }

      // Caso 2: Lista de turmas virtuais, diários ou slots planos
      const list = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload.results) ? payload.results
          : (Array.isArray(payload.turmas) ? payload.turmas
            : (Array.isArray(payload.horarios) ? payload.horarios
              : (Array.isArray(payload.diarios) ? payload.diarios
                : (Array.isArray(payload.aulas) ? payload.aulas : [payload])))));

      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const diarioId = item.codigo_diario || item.diario || item.id || '';
        const subjRaw = pickText(item.descricao) || pickText(item.disciplina) || pickText(item.componente_curricular) || pickText(item.componente) || pickText(item.nome) || pickText(item.sigla);
        const subject = cleanNameFn(subjRaw);
        const room = extractRoom(item);
        const teacher = extractTeacher(item);
        const subjectId = matchSubjectId(diarioId, subject);
        const color = colorFor(subject);
        const shift = mapSuapShiftValue(item.turno ?? item.periodo_turno) || inheritedShift;

        const hasDayKey = item.dia_semana !== undefined || item.dia !== undefined || item.dia_da_semana !== undefined;
        const hasFlatTimeOrPeriod = Boolean(
          item.hora_inicio || item.horario_inicio || item.inicio || item.horario ||
          item.aula !== undefined || item.aulas !== undefined || item.numero !== undefined || item.ordem !== undefined
        );
        const schedField = item.horarios_de_aula ?? item.horario_de_aula ?? item.horarios_aula ?? item.horarios ?? item.horario ?? item.aulas;

        if (hasDayKey && hasFlatTimeOrPeriod) {
          const parsed = parseSuapScheduleField([item], { subject, subjectId, room, teacher, color, shift });
          if (parsed.length) {
            rawSlots.push(...parsed);
            continue;
          }
        }
        if (schedField) {
          const parsed = parseSuapScheduleField(schedField, { subject, subjectId, room, teacher, color, shift });
          rawSlots.push(...parsed);
        }
      }

      return mergeContiguousScheduleSlots(dedupeScheduleRawSlots(rawSlots, normName));
    }

    function dedupeScheduleRawSlots(rawSlots, normName) {
      const seen = new Set();
      const deduped = [];
      for (const sl of rawSlots) {
        const sig = `${sl.day}|${sl.start}|${sl.end}|${normName(sl.subject)}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        deduped.push(sl);
      }
      return deduped;
    }

    /* =========================================================================
       2B. FUNÇÕES PURAS DAS FERRAMENTAS DO MENU DE OPÇÕES
       ========================================================================= */
    function normalizeSafeExternalUrl(rawUrl) {
      const trimmed = String(rawUrl || '').trim();
      if (!trimmed) return '';
      if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const u = new URL(candidate);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        if (!u.hostname || !u.hostname.includes('.')) return '';
        return u.href;
      } catch (e) {
        return '';
      }
    }

    function normalizeSubjectNotesMap(raw) {
      const out = {};
      if (!raw || typeof raw !== 'object') return out;
      Object.entries(raw).forEach(([key, val]) => {
        if (!key || !val || typeof val !== 'object') return;
        const text = String(val.text || '').slice(0, 12000);
        const links = Array.isArray(val.links)
          ? val.links.slice(0, 40).map(lk => {
              const url = normalizeSafeExternalUrl(lk && lk.url);
              const title = String((lk && lk.title) || '').trim().slice(0, 80);
              if (!url) return null;
              return { id: safeId(lk.id), title: title || url.replace(/^https?:\/\//i, '').slice(0, 40), url };
            }).filter(Boolean)
          : [];
        if (text.trim() || links.length) {
          out[String(key)] = {
            text,
            links,
            updatedAt: String(val.updatedAt || '')
          };
        }
      });
      return out;
    }

    function normalizeStudentProfile(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      return {
        nome: String(src.nome || '').trim().slice(0, 140),
        nomeUsual: String(src.nomeUsual || '').trim().slice(0, 100),
        matricula: String(src.matricula || '').trim().slice(0, 40),
        curso: String(src.curso || '').trim().slice(0, 160),
        campus: String(src.campus || '').trim().slice(0, 100),
        turma: String(src.turma || '').trim().slice(0, 80),
        situacao: String(src.situacao || '').trim().slice(0, 60),
        ira: src.ira === null || src.ira === undefined || src.ira === '' ? '' : String(src.ira).trim().slice(0, 20),
        email: String(src.email || '').trim().slice(0, 120),
        updatedAt: String(src.updatedAt || '')
      };
    }

    function extractStudentProfileFromSuap(raw) {
      if (!raw || typeof raw !== 'object') return normalizeStudentProfile({});
      const v = (raw.vinculo && typeof raw.vinculo === 'object') ? raw.vinculo : {};
      const pick = (...vals) => {
        for (const x of vals) {
          if (x === null || x === undefined) continue;
          if (typeof x === 'object') {
            const sub = x.descricao || x.nome || x.sigla || '';
            if (String(sub).trim()) return String(sub).trim();
          } else if (String(x).trim()) {
            return String(x).trim();
          }
        }
        return '';
      };
      const rawIra = v.ira ?? v.coeficiente_rendimento ?? v.cr ?? raw.ira ?? raw.coeficiente_rendimento ?? '';
      let iraStr = '';
      if (rawIra !== '' && rawIra !== null && rawIra !== undefined) {
        const n = Number(String(rawIra).replace(',', '.'));
        iraStr = Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : String(rawIra).trim();
      }
      return normalizeStudentProfile({
        nome: pick(raw.nome_registro, raw.nome, v.nome),
        nomeUsual: pick(raw.nome_usual, raw.nome_social, raw.nome, v.nome),
        matricula: pick(raw.matricula, v.matricula),
        curso: pick(v.curso, raw.curso),
        campus: pick(v.campus, raw.campus, v.unidade_organizacional),
        turma: pick(v.turma, raw.turma, v.linha_pesquisa),
        situacao: pick(v.situacao, raw.situacao, v.situacao_sistemica),
        ira: iraStr,
        email: pick(raw.email, raw.email_academico, raw.email_google_classroom, raw.email_secundario),
        updatedAt: new Date().toISOString()
      });
    }

    function buildTodayDigest(appState, nowDate = new Date()) {
      const todayJsDay = nowDate.getDay(); // 0=Dom, 1=Seg..6=Sáb
      const todayISO = toLocalISO(nowDate);
      const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();

      const allSlots = sortScheduleSlots(appState.schedule || []);
      const todayClasses = allSlots.filter(s => s.day === todayJsDay).map(s => {
        const st = parseTimeToMinutes(s.start) ?? 0;
        const en = parseTimeToMinutes(s.end) ?? 0;
        let phase = 'upcoming';
        if (nowMins >= st && nowMins < en) phase = 'ongoing';
        else if (nowMins >= en) phase = 'done';
        return Object.assign({}, s, {
          phase,
          shift: st < 12 * 60 + 30 ? 'Manhã' : (st < 18 * 60 + 30 ? 'Tarde' : 'Noite')
        });
      });

      const dueSoonTasks = (appState.tasks || [])
        .filter(t => isTaskPendingActive(t) && daysUntil(t.dueDate) <= 1)
        .sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate));

      const checklist = (Array.isArray(appState.dailyChecklist) ? appState.dailyChecklist : [])
        .filter(item => item && (!item.done || item.dateISO === todayISO));

      const doneChecklistCount = checklist.filter(i => i.done).length;
      return {
        todayISO,
        todayJsDay,
        todayClasses,
        dueSoonTasks,
        checklist,
        doneChecklistCount,
        totalChecklistCount: checklist.length
      };
    }

    function computeGradeEvolutionAnalytics(subjects = [], config = {}) {
      const stageCount = Number(config.stages) === 4 ? 4 : 3;
      const meta = Number(config.meta) > 0 ? Number(config.meta) : 60;
      const list = Array.isArray(subjects) ? subjects : [];

      const stageStats = [];
      for (let i = 0; i < stageCount; i++) {
        const vals = [];
        for (const s of list) {
          const st = s.stages && s.stages[i];
          if (!st) continue;
          const eff = Math.max(Number(st.nota) || 0, Number(st.rec) || 0);
          if (eff > 0) vals.push(eff);
        }
        const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
        stageStats.push({
          index: i,
          label: stageCount === 4 ? `${i + 1}º Bim` : `${i + 1}º Trim`,
          avg,
          count: vals.length
        });
      }

      const activeStages = stageStats.filter(s => s.avg !== null);
      let overallDelta = null;
      if (activeStages.length >= 2) {
        const last = activeStages[activeStages.length - 1].avg;
        const prev = activeStages[activeStages.length - 2].avg;
        overallDelta = Math.round((last - prev) * 100) / 100;
      }

      const rows = list.map(s => {
        const perStage = [];
        for (let i = 0; i < stageCount; i++) {
          const st = s.stages && s.stages[i];
          perStage.push(st ? Math.max(Number(st.nota) || 0, Number(st.rec) || 0) : 0);
        }
        const total = Math.round(perStage.reduce((a, b) => a + b, 0) * 100) / 100;
        const nonZero = perStage.map((v, idx) => ({ v, idx })).filter(x => x.v > 0);
        let trend = null;
        if (nonZero.length >= 2) {
          trend = Math.round((nonZero[nonZero.length - 1].v - nonZero[nonZero.length - 2].v) * 100) / 100;
        }
        return {
          id: s.id,
          name: s.name,
          perStage,
          total,
          missing: Math.max(0, Math.round((meta - total) * 100) / 100),
          approved: total >= meta,
          trend
        };
      }).sort((a, b) => b.total - a.total);

      const overallAvg = rows.length
        ? Math.round((rows.reduce((a, r) => a + r.total, 0) / rows.length) * 100) / 100
        : 0;
      const approvedCount = rows.filter(r => r.approved).length;
      const improvingCount = rows.filter(r => r.trend !== null && r.trend > 0).length;
      const decliningCount = rows.filter(r => r.trend !== null && r.trend < 0).length;

      return {
        stageCount,
        meta,
        stageStats,
        activeStages,
        overallAvg,
        overallDelta,
        approvedCount,
        totalSubjects: rows.length,
        improvingCount,
        decliningCount,
        bestSubject: rows[0] || null,
        focusSubject: rows.length ? rows[rows.length - 1] : null,
        rows
      };
    }

    function findDueClassAlerts(scheduleSlots = [], prefs = {}, nowDate = new Date()) {
      if (!prefs || !prefs.enabled) return [];
      const leadMinutes = Math.max(1, Math.min(60, Number(prefs.leadMinutes) || 10));
      const todayJsDay = nowDate.getDay();
      const todayISO = toLocalISO(nowDate);
      const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
      const alerted = (prefs.alertedKeys && typeof prefs.alertedKeys === 'object') ? prefs.alertedKeys : {};
      const onlyWithRoom = Boolean(prefs.onlyWithRoom);

      const due = [];
      const todaySlots = sortScheduleSlots(scheduleSlots).filter(s => s.day === todayJsDay);
      for (const sl of todaySlots) {
        if (onlyWithRoom && !String(sl.room || '').trim()) continue;
        const st = parseTimeToMinutes(sl.start);
        if (st === null) continue;
        const diff = st - nowMins;
        const key = `${todayISO}|${sl.id}`;
        if (diff > 0 && diff <= leadMinutes && !alerted[key]) {
          const details = [
            `${sl.start}–${sl.end}`,
            sl.room ? sl.room : '',
            sl.teacher ? sl.teacher : ''
          ].filter(Boolean).join(' · ');
          due.push({
            key,
            slot: sl,
            minutesUntil: diff,
            title: `Aula em ${diff} min: ${sl.subject}`,
            body: details || `Sua aula começa às ${sl.start}.`
          });
        }
      }
      return due;
    }

    function normalizeSyncChangelog(raw) {
      if (!Array.isArray(raw)) return [];
      const validTypes = ['grade', 'absence', 'subject_added', 'moodle_new', 'moodle_deadline'];
      return raw.slice(0, 15).map(batch => {
        if (!batch || typeof batch !== 'object') return null;
        const entries = Array.isArray(batch.entries)
          ? batch.entries.slice(0, 40).map(e => {
              if (!e || typeof e !== 'object') return null;
              const type = validTypes.includes(e.type) ? e.type : 'grade';
              return {
                type,
                subject: String(e.subject || '').trim().slice(0, 120),
                label: String(e.label || '').trim().slice(0, 140),
                prevText: String(e.prevText || '').trim().slice(0, 60),
                nextText: String(e.nextText || '').trim().slice(0, 60),
                deltaNum: Number.isFinite(Number(e.deltaNum)) ? Math.round(Number(e.deltaNum) * 100) / 100 : null,
                deltaLabel: String(e.deltaLabel || '').trim().slice(0, 60),
                newlyApproved: Boolean(e.newlyApproved)
              };
            }).filter(e => e && (e.subject || e.label))
          : [];
        if (!entries.length) return null;
        return {
          id: safeId(batch.id),
          at: String(batch.at || new Date().toISOString()),
          source: batch.source === 'moodle' ? 'moodle' : 'suap',
          sourceLabel: String(batch.sourceLabel || (batch.source === 'moodle' ? 'Moodle (AVA)' : 'SUAP')).trim().slice(0, 80),
          seen: Boolean(batch.seen),
          entries
        };
      }).filter(Boolean);
    }

    function computeBoletimSyncDiff(prevSubjects = [], prevAbsPct = null, nextSubjects = [], nextAbsPct = null, config = {}) {
      if (!Array.isArray(prevSubjects) || prevSubjects.length === 0) return [];
      const stagesCount = Number(config.stages) === 4 ? 4 : 3;
      const meta = Number(config.meta) > 0 ? Number(config.meta) : 60;
      const entries = [];

      const normName = s => String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      const fmtBr = n => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const stageName = i => stagesCount === 4 ? `${i + 1}º Bim` : `${i + 1}º Trim`;
      const effOf = st => Math.max(Number(st?.nota) || 0, Number(st?.rec) || 0);

      for (const nextSubj of (Array.isArray(nextSubjects) ? nextSubjects : [])) {
        const prevSubj = prevSubjects.find(p => normName(p.name) === normName(nextSubj.name));
        if (!prevSubj) {
          entries.push({
            type: 'subject_added',
            subject: String(nextSubj.name || 'Disciplina').trim(),
            label: 'Nova disciplina no boletim',
            prevText: '',
            nextText: '',
            deltaNum: null,
            deltaLabel: 'Nova matéria',
            newlyApproved: false
          });
          continue;
        }

        let prevTotal = 0;
        let nextTotal = 0;
        for (let i = 0; i < stagesCount; i++) {
          prevTotal += effOf(prevSubj.stages && prevSubj.stages[i]);
          nextTotal += effOf(nextSubj.stages && nextSubj.stages[i]);
        }
        const newlyApproved = prevTotal < meta && nextTotal >= meta;

        for (let i = 0; i < stagesCount; i++) {
          const pSt = (prevSubj.stages && prevSubj.stages[i]) || { nota: 0, rec: 0, faltas: null };
          const nSt = (nextSubj.stages && nextSubj.stages[i]) || { nota: 0, rec: 0, faltas: null };

          const pNota = Number(pSt.nota) || 0;
          const nNota = Number(nSt.nota) || 0;
          if (Math.abs(nNota - pNota) >= 0.05) {
            const diff = Math.round((nNota - pNota) * 100) / 100;
            entries.push({
              type: 'grade',
              subject: String(nextSubj.name || 'Disciplina').trim(),
              label: stageName(i),
              prevText: fmtBr(pNota),
              nextText: fmtBr(nNota),
              deltaNum: diff,
              deltaLabel: `${diff >= 0 ? '+' : ''}${fmtBr(diff)} pts`,
              newlyApproved
            });
          }

          const pRec = Number(pSt.rec) || 0;
          const nRec = Number(nSt.rec) || 0;
          if (Math.abs(nRec - pRec) >= 0.05) {
            const diff = Math.round((nRec - pRec) * 100) / 100;
            entries.push({
              type: 'grade',
              subject: String(nextSubj.name || 'Disciplina').trim(),
              label: `Rec ${stageName(i)}`,
              prevText: fmtBr(pRec),
              nextText: fmtBr(nRec),
              deltaNum: diff,
              deltaLabel: `${diff >= 0 ? '+' : ''}${fmtBr(diff)} pts`,
              newlyApproved
            });
          }
        }

        // Faltas por disciplina (meta.faltasTotal)
        const pFaltas = prevSubj.meta && prevSubj.meta.faltasTotal !== null && prevSubj.meta.faltasTotal !== undefined
          ? Number(prevSubj.meta.faltasTotal)
          : null;
        const nFaltas = nextSubj.meta && nextSubj.meta.faltasTotal !== null && nextSubj.meta.faltasTotal !== undefined
          ? Number(nextSubj.meta.faltasTotal)
          : null;
        if (pFaltas !== null && nFaltas !== null && Number.isFinite(pFaltas) && Number.isFinite(nFaltas) && Math.abs(nFaltas - pFaltas) >= 1) {
          const diffF = Math.round(nFaltas - pFaltas);
          entries.push({
            type: 'absence',
            subject: String(nextSubj.name || 'Disciplina').trim(),
            label: 'Faltas na disciplina',
            prevText: `${pFaltas}`,
            nextText: `${nFaltas}`,
            deltaNum: diffF,
            deltaLabel: `${diffF > 0 ? '+' : ''}${diffF} falta${Math.abs(diffF) === 1 ? '' : 's'}`,
            newlyApproved: false
          });
        }
      }

      if (prevAbsPct !== null && nextAbsPct !== null && Number.isFinite(Number(prevAbsPct)) && Number.isFinite(Number(nextAbsPct))) {
        const diffPct = Math.round((Number(nextAbsPct) - Number(prevAbsPct)) * 100) / 100;
        if (Math.abs(diffPct) >= 0.1) {
          entries.push({
            type: 'absence',
            subject: 'Frequência Global',
            label: 'Percentual geral de faltas',
            prevText: `${fmtBr(prevAbsPct)}%`,
            nextText: `${fmtBr(nextAbsPct)}%`,
            deltaNum: diffPct,
            deltaLabel: `${diffPct > 0 ? '+' : ''}${fmtBr(diffPct)}%`,
            newlyApproved: false
          });
        }
      }

      return entries;
    }

    function computeMoodleSyncDiff(addedItems = [], changedDeadlines = []) {
      const entries = [];
      for (const item of (Array.isArray(addedItems) ? addedItems : [])) {
        if (!item || !item.title) continue;
        entries.push({
          type: 'moodle_new',
          subject: String(item.subjectName || 'Moodle (AVA)').trim(),
          label: String(item.title).trim(),
          prevText: '',
          nextText: String(item.dueDateBR || '').trim(),
          deltaNum: null,
          deltaLabel: item.dueDateBR ? `Entrega ${item.dueDateBR}` : 'Nova atividade',
          newlyApproved: false
        });
      }
      for (const ch of (Array.isArray(changedDeadlines) ? changedDeadlines : [])) {
        if (!ch || !ch.title) continue;
        entries.push({
          type: 'moodle_deadline',
          subject: String(ch.subjectName || 'Moodle (AVA)').trim(),
          label: String(ch.title).trim(),
          prevText: String(ch.oldDateBR || '').trim(),
          nextText: String(ch.newDateBR || '').trim(),
          deltaNum: null,
          deltaLabel: 'Prazo alterado',
          newlyApproved: false
        });
      }
      return entries;
    }

    function summarizeSyncDiffBatch(batch) {
      const list = Array.isArray(batch?.entries) ? batch.entries : [];
      const grades = list.filter(e => e.type === 'grade').length;
      const absences = list.filter(e => e.type === 'absence').length;
      const moodle = list.filter(e => e.type === 'moodle_new' || e.type === 'moodle_deadline').length;
      const added = list.filter(e => e.type === 'subject_added').length;
      const parts = [];
      if (grades) parts.push(`${grades} nota${grades === 1 ? '' : 's'}`);
      if (absences) parts.push(`${absences} falta${absences === 1 ? '' : 's'}`);
      if (moodle) parts.push(`${moodle} Moodle`);
      if (added) parts.push(`${added} matéria${added === 1 ? '' : 's'}`);
      return { total: list.length, grades, absences, moodle, added, summaryText: parts.join(' · ') || 'Atualizado' };
    }

    /* =========================================================================
       2.6 DOMÍNIOS CONFIÁVEIS E ADEQUAÇÃO LGPD
       ========================================================================= */
    const POLICY_VERSION = '2026.2';

    function isTrustedIfmgUrl(raw) {
      const s = String(raw || '').trim();
      if (!s) return false;
      try {
        const u = new URL(s);
        if (u.protocol !== 'https:') return false;
        if (u.username || u.password) return false;
        const host = u.hostname.toLowerCase();
        return host === 'ifmg.edu.br' || host.endsWith('.ifmg.edu.br');
      } catch (e) {
        return false;
      }
    }

    function isValidRelayUrl(raw) {
      const s = String(raw || '').trim();
      if (!s) return true;
      try {
        const u = new URL(s);
        if (u.username || u.password) return false;
        const host = u.hostname.toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1') {
          return u.protocol === 'http:' || u.protocol === 'https:';
        }
        return u.protocol === 'https:' && Boolean(host) && host.includes('.');
      } catch (e) {
        return false;
      }
    }

    function normalizeLgpdConsent(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      const accepted = Boolean(src.accepted);
      return {
        accepted,
        version: accepted ? String(src.version || POLICY_VERSION).slice(0, 24) : '',
        acceptedAt: accepted ? String(src.acceptedAt || '').slice(0, 40) : ''
      };
    }

    const ACCENT_COLOR_KEYS = ['teal', 'sky', 'emerald', 'indigo', 'amber', 'rose'];
    const FONT_SCALE_KEYS = ['sm', 'md', 'lg'];
    const CLASS_TYPE_LABELS = { teorica: 'Teórica', pratica: 'Lab', ead: 'EAD' };

    const IFMG_BETIM_CALENDAR_2026 = {
      title: 'IFMG Campus Betim · 2026 (Res. nº 4/2025)',
      portalUrl: 'https://www.ifmg.edu.br/betim/ensino-1/calendario-academico',
      pdfIntegradoUrl: 'https://www.ifmg.edu.br/betim/ensino/calendarios/2026/calendario-academico-2026-versao-01-12-2025-integrado.pdf',
      stages: [
        { label: '1ª Etapa', startISO: '2026-02-23', endISO: '2026-05-30' },
        { label: '2ª Etapa', startISO: '2026-06-01', endISO: '2026-09-12' },
        { label: '3ª Etapa', startISO: '2026-09-14', endISO: '2026-12-18' },
      ]
    };

    function createDefaultBrazilianHolidays() {
      const entries = [
        // IFMG Campus Betim — Calendário Acadêmico 2026 (Resolução nº 4/2025 + Feriados Betim/MG e Nacionais)
        ['2026-01-01', 'Confraternização Universal (Feriado)'],
        ['2026-02-16', 'Carnaval (Recesso)'],
        ['2026-02-17', 'Carnaval (Recesso)'],
        ['2026-02-18', 'Quarta-feira de Cinzas (Recesso)'],
        ['2026-04-03', 'Sexta-feira Santa (Feriado)'],
        ['2026-04-20', 'Recesso Escolar (IFMG Betim)'],
        ['2026-04-21', 'Tiradentes (Feriado)'],
        ['2026-05-01', 'Dia do Trabalhador (Feriado)'],
        ['2026-06-04', 'Corpus Christi (Feriado Municipal Betim)'],
        ['2026-06-05', 'Recesso Escolar (IFMG Betim)'],
        ['2026-07-16', 'Nossa Sra. do Carmo (Padroeira de Betim)'],
        ['2026-09-07', 'Independência do Brasil (Feriado)'],
        ['2026-10-12', 'Nossa Sra. Aparecida (Feriado)'],
        ['2026-10-13', 'Recesso Escolar (IFMG Betim)'],
        ['2026-10-14', 'Recesso — Dia do Servidor Público (IFMG Betim)'],
        ['2026-11-02', 'Finados (Feriado)'],
        ['2026-11-15', 'Proclamação da República (Feriado)'],
        ['2026-11-20', 'Consciência Negra (Feriado)'],
        ['2026-12-25', 'Natal (Feriado)'],
        // Feriados Nacionais & Municipais de Betim — 2027
        ['2027-01-01', 'Confraternização Universal (Feriado)'],
        ['2027-02-08', 'Carnaval (Recesso)'],
        ['2027-02-09', 'Carnaval (Recesso)'],
        ['2027-02-10', 'Quarta-feira de Cinzas (Recesso)'],
        ['2027-03-26', 'Sexta-feira Santa (Feriado)'],
        ['2027-04-21', 'Tiradentes (Feriado)'],
        ['2027-05-01', 'Dia do Trabalhador (Feriado)'],
        ['2027-05-27', 'Corpus Christi (Feriado Municipal Betim)'],
        ['2027-07-16', 'Nossa Sra. do Carmo (Padroeira de Betim)'],
        ['2027-09-07', 'Independência do Brasil (Feriado)'],
        ['2027-10-12', 'Nossa Sra. Aparecida (Feriado)'],
        ['2027-11-02', 'Finados (Feriado)'],
        ['2027-11-15', 'Proclamação da República (Feriado)'],
        ['2027-11-20', 'Consciência Negra (Feriado)'],
        ['2027-12-25', 'Natal (Feriado)'],
      ];
      return entries.map(([dateISO, name]) => ({
        id: `hol_${dateISO.replace(/-/g, '')}`,
        dateISO,
        name
      }));
    }

    function createDefaultStudyTools() {
      return [
        { id: 'st_geogebra', name: 'GeoGebra', url: 'https://www.geogebra.org/calculator' },
        { id: 'st_desmos', name: 'Desmos', url: 'https://www.desmos.com/calculator' },
        { id: 'st_overleaf', name: 'Overleaf', url: 'https://www.overleaf.com/' },
        { id: 'st_canva', name: 'Canva', url: 'https://www.canva.com/' },
        { id: 'st_github', name: 'GitHub', url: 'https://github.com/' },
        { id: 'st_wolfram', name: 'WolframAlpha', url: 'https://www.wolframalpha.com/' },
      ];
    }

    function normalizeHolidays(rawList) {
      if (!Array.isArray(rawList)) return createDefaultBrazilianHolidays();
      const seen = new Set();
      const out = [];
      for (const item of rawList.slice(0, 80)) {
        if (!item || typeof item !== 'object') continue;
        const dateISO = String(item.dateISO || '').trim();
        const name = String(item.name || '').trim().slice(0, 80);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO) || !name) continue;
        const key = `${dateISO}|${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ id: safeId(item.id), dateISO, name });
      }
      return out.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    }

    function normalizeStudyTools(rawList) {
      if (!Array.isArray(rawList)) return createDefaultStudyTools();
      const seen = new Set();
      const out = [];
      for (const item of rawList.slice(0, 24)) {
        if (!item || typeof item !== 'object') continue;
        const url = normalizeSafeExternalUrl(item.url);
        const name = String(item.name || '').trim().slice(0, 36);
        if (!url || !name || seen.has(url)) continue;
        seen.add(url);
        out.push({ id: safeId(item.id), name, url });
      }
      return out;
    }

    function createInitialState() {
      // Estado inicial limpo (sem notas pré-carregadas, pronto para cada estudante entrar com seu próprio login)
      return {
        activeTab: 'overview',
        overviewFilter: 'all',
        overviewTodayExpanded: true,
        suapFilter: 'all',
        scheduleViewMode: 'week',
        theme: 'dark',
        accentColor: 'teal',
        fontScale: 'md',
        glassEffect: true,
        privacyMode: false,
        cloudAutoSync: true,
        studentInfo: '',
        lastImport: null,
        lastSyncCheckedAt: '',
        lastBackupAt: '',
        editsSinceBackup: 0,
        workspaceUpdatedAt: '',
        scheduleSyncedAt: '',
        scheduleSyncLabel: '',
        absencePct: 0,
        config: {
          stages: 3,
          meta: 60,
          absenceLimit: 25,
          bellPreset: 'ifmg_betim',
          suapUrl: 'https://suap.ifmg.edu.br/accounts/login/?next=/',
          moodleUrl: 'https://ava.betim.ifmg.edu.br/moodle/',
          relayUrl: ''
        },
        lgpdConsent: normalizeLgpdConsent({}),
        notifPrefs: {
          grades: true,
          moodle: true,
          moodle1Day: true,
          weeklyDigest: true,
          weeklyDigestHour: 19,
          intervalMin: 15,
          lastDueReminderDate: '',
          lastMoodle1DayKey: '',
          lastWeeklyDigestKey: '',
          fcmTokenPreview: '',
          fcmSyncedAt: '',
          fcmStatus: ''
        },
        classAlertPrefs: {
          enabled: false,
          leadMinutes: 10,
          onlyWithRoom: false,
          alertedKeys: {}
        },
        studentProfile: normalizeStudentProfile({}),
        subjectNotes: {},
        flashcards: [],
        savedVideos: [],
        holidays: createDefaultBrazilianHolidays(),
        studyTools: createDefaultStudyTools(),
        dailyChecklist: [],
        syncChangelog: [],
        even3Certificates: [],
        even3HoursGoal: 60,
        even3Email: '',
        notifications: [],
        avaGrades: [],
        subjects: [],
        schedule: [],
        tasks: []
      };
    }

    function normalizeFlashcards(rawList, remap) {
      if (!Array.isArray(rawList)) return [];
      const seen = new Set();
      const out = [];
      for (const item of rawList.slice(0, 300)) {
        if (!item || typeof item !== 'object') continue;
        const front = String(item.front || '').trim().slice(0, 260);
        const back = String(item.back || '').trim().slice(0, 600);
        if (!front || !back) continue;
        const id = safeId(item.id);
        if (seen.has(id)) continue;
        seen.add(id);
        const rawSubj = String(item.subjectKey || 'geral').trim() || 'geral';
        const subjectKey = (remap && remap[rawSubj]) ? remap[rawSubj] : rawSubj;
        out.push({
          id,
          subjectKey,
          front,
          back,
          hits: Math.max(0, Math.round(Number(item.hits) || 0)),
          reviews: Math.max(0, Math.round(Number(item.reviews) || 0)),
          lastReviewedAt: String(item.lastReviewedAt || '')
        });
      }
      return out;
    }

    function normalizeSavedVideos(rawList, remap) {
      if (!Array.isArray(rawList)) return [];
      const seen = new Set();
      const out = [];
      for (const item of rawList.slice(0, 150)) {
        if (!item || typeof item !== 'object') continue;
        const url = normalizeSafeExternalUrl(item.url);
        if (!url) continue;
        const id = safeId(item.id);
        if (seen.has(id)) continue;
        seen.add(id);
        const rawSubj = String(item.subjectKey || 'geral').trim() || 'geral';
        const subjectKey = (remap && remap[rawSubj]) ? remap[rawSubj] : rawSubj;
        out.push({
          id,
          title: String(item.title || 'Vídeo salvo').trim().slice(0, 140) || 'Vídeo salvo',
          url: url.slice(0, 1200),
          subjectKey,
          watched: Boolean(item.watched),
          createdAt: String(item.createdAt || new Date().toISOString())
        });
      }
      return out;
    }

    function normalizeAvaGrades(raw, remap) {
      if (!Array.isArray(raw)) return [];
      const out = [];
      const seen = new Set();
      for (const c of raw.slice(0, 60)) {
        if (!c || typeof c !== 'object') continue;
        const courseId = String(c.courseId || c.id || '').trim().slice(0, 40);
        if (!courseId || seen.has(courseId)) continue;
        seen.add(courseId);
        const rawSubj = String(c.subjectId || '').trim();
        const subjectId = rawSubj ? ((remap && remap[rawSubj]) || safeId(rawSubj)) : '';
        const items = Array.isArray(c.items) ? c.items.slice(0, 120).map(it => {
          if (!it || typeof it !== 'object') return null;
          const title = String(it.title || '').trim().slice(0, 140);
          if (!title) return null;
          return {
            id: String(it.id || uid()).slice(0, 80),
            title,
            module: String(it.module || '').trim().slice(0, 32),
            nota: parseNumOrNull(it.nota),
            max: parseNumOrNull(it.max),
            gradeText: String(it.gradeText || '').trim().slice(0, 40),
            dateStr: String(it.dateStr || '').trim().slice(0, 20),
            stageIdx: Number.isInteger(Number(it.stageIdx)) ? Math.max(0, Math.min(3, Number(it.stageIdx))) : 0,
            feedback: String(it.feedback || '').trim().slice(0, 220)
          };
        }).filter(Boolean) : [];
        out.push({
          courseId,
          courseName: String(c.courseName || 'Disciplina AVA').trim().slice(0, 140),
          shortName: String(c.shortName || '').trim().slice(0, 60),
          subjectId,
          courseTotal: parseNumOrNull(c.courseTotal),
          courseMax: parseNumOrNull(c.courseMax),
          courseGradeText: String(c.courseGradeText || '').trim().slice(0, 40),
          syncedAt: String(c.syncedAt || '').slice(0, 40),
          items
        });
      }
      return out;
    }

    function normalizeState(raw) {
      const def = createInitialState();
      if (!raw || typeof raw !== 'object') return def;
      const remap = {};
      const subjects = Array.isArray(raw.subjects) ? raw.subjects.map(s => {
        const stages = makeDefaultStages();
        for (let i = 0; i < 4; i++) {
          const src = s.stages && s.stages[i] ? s.stages[i] : {};
          stages[i] = {
            nota: Math.max(0, parseNumOrNull(src.nota) ?? 0),
            suapGradePosted: src.suapGradePosted,
            rec: Math.max(0, parseRecZeroDefault(src.rec)),
            faltas: parseNumOrNull(src.faltas),
            maxPoints: parseNumOrNull(src.maxPoints),
            items: normalizeStageItems(src.items)
          };
        }
        const id = safeId(s.id);
        if (s.id) remap[String(s.id)] = id;
        return {
          id,
          name: String(s.name || 'Disciplina').trim(),
          meta: normalizeSubjectMeta(s.meta),
          stages
        };
      }) : [];

      const rawAlerts = raw.classAlertPrefs && typeof raw.classAlertPrefs === 'object' ? raw.classAlertPrefs : {};
      const todayISO = toLocalISO(new Date());
      const prunedAlertKeys = {};
      if (rawAlerts.alertedKeys && typeof rawAlerts.alertedKeys === 'object') {
        Object.keys(rawAlerts.alertedKeys).forEach(k => {
          if (k.startsWith(todayISO + '|')) prunedAlertKeys[k] = true;
        });
      }

      const rawNotes = normalizeSubjectNotesMap(raw.subjectNotes);
      const remappedNotes = {};
      Object.entries(rawNotes).forEach(([k, v]) => {
        remappedNotes[remap[k] || k] = v;
      });

      return {
        activeTab: ['overview', 'suap', 'schedule', 'moodle', 'options'].includes(raw.activeTab)
          ? raw.activeTab
          : (raw.activeTab === 'extra' ? 'options' : 'overview'),
        overviewFilter: ['all', 'urgent', 'moodle'].includes(raw.overviewFilter) ? raw.overviewFilter : 'all',
        overviewTodayExpanded: raw.overviewTodayExpanded !== false,
        suapFilter: ['all', 'approved', 'close', 'need'].includes(raw.suapFilter) ? raw.suapFilter : 'all',
        scheduleViewMode: ['week', 'day', 'month'].includes(raw.scheduleViewMode) ? raw.scheduleViewMode : 'week',
        theme: ['light', 'dark', 'system'].includes(raw.theme) ? raw.theme : 'dark',
        accentColor: ACCENT_COLOR_KEYS.includes(raw.accentColor) ? raw.accentColor : 'teal',
        fontScale: FONT_SCALE_KEYS.includes(raw.fontScale) ? raw.fontScale : 'md',
        glassEffect: raw.glassEffect !== false,
        privacyMode: Boolean(raw.privacyMode),
        cloudAutoSync: raw.cloudAutoSync !== false,
        studentInfo: String(raw.studentInfo || ''),
        lastImport: raw.lastImport && raw.lastImport.name
          ? { name: String(raw.lastImport.name), at: String(raw.lastImport.at || ''), count: Number(raw.lastImport.count) || 0 }
          : null,
        lastSyncCheckedAt: String(raw.lastSyncCheckedAt || ''),
        lastBackupAt: String(raw.lastBackupAt || ''),
        editsSinceBackup: Math.max(0, Math.min(9999, Math.round(Number(raw.editsSinceBackup) || 0))),
        workspaceUpdatedAt: String(raw.workspaceUpdatedAt || ''),
        scheduleSyncedAt: String(raw.scheduleSyncedAt || ''),
        scheduleSyncLabel: String(raw.scheduleSyncLabel || ''),
        absencePct: Number.isFinite(Number(raw.absencePct)) ? Math.max(0, Math.min(100, Math.round(Number(raw.absencePct) * 100) / 100)) : 0,
        config: (() => {
          const suapCand = normalizeUrl(raw.config?.suapUrl, def.config.suapUrl);
          const moodleCand = normalizeUrl(
            /moodle\.ifmg\.edu\.br/i.test(String(raw.config?.moodleUrl || '')) ? '' : raw.config?.moodleUrl,
            def.config.moodleUrl
          );
          const relayCand = String(raw.config?.relayUrl || '').trim().replace(/\/+$/, '');
          return {
            stages: Number(raw.config?.stages) === 4 ? 4 : 3,
            meta: Number(raw.config?.meta) > 0 ? Number(raw.config.meta) : 60,
            absenceLimit: Number(raw.config?.absenceLimit) > 0 ? Number(raw.config.absenceLimit) : 25,
            bellPreset: SUAP_BELL_PRESETS[raw.config?.bellPreset] ? raw.config.bellPreset : 'ifmg_betim',
            suapUrl: isTrustedIfmgUrl(suapCand) ? suapCand : def.config.suapUrl,
            moodleUrl: isTrustedIfmgUrl(moodleCand) ? moodleCand : def.config.moodleUrl,
            relayUrl: (relayCand && isValidRelayUrl(relayCand)) ? relayCand : ''
          };
        })(),
        lgpdConsent: normalizeLgpdConsent(raw.lgpdConsent),
        notifPrefs: {
          grades: raw.notifPrefs?.grades !== false,
          moodle: raw.notifPrefs?.moodle !== false,
          moodle1Day: raw.notifPrefs?.moodle1Day !== false,
          weeklyDigest: raw.notifPrefs?.weeklyDigest !== false,
          weeklyDigestHour: (() => {
            const h = Number(raw.notifPrefs?.weeklyDigestHour);
            return Number.isInteger(h) && h >= 17 && h <= 22 ? h : 19;
          })(),
          intervalMin: [0, 5, 15, 30].includes(Number(raw.notifPrefs?.intervalMin)) ? Number(raw.notifPrefs?.intervalMin) : 15,
          lastDueReminderDate: String(raw.notifPrefs?.lastDueReminderDate || ''),
          lastMoodle1DayKey: String(raw.notifPrefs?.lastMoodle1DayKey || ''),
          lastWeeklyDigestKey: String(raw.notifPrefs?.lastWeeklyDigestKey || ''),
          fcmTokenPreview: String(raw.notifPrefs?.fcmTokenPreview || '').slice(0, 32),
          fcmSyncedAt: String(raw.notifPrefs?.fcmSyncedAt || '').slice(0, 40),
          fcmStatus: ['active_token', 'prefs_synced', ''].includes(raw.notifPrefs?.fcmStatus) ? raw.notifPrefs.fcmStatus : ''
        },
        classAlertPrefs: {
          enabled: Boolean(rawAlerts.enabled),
          leadMinutes: [5, 10, 15, 30].includes(Number(rawAlerts.leadMinutes)) ? Number(rawAlerts.leadMinutes) : 10,
          onlyWithRoom: Boolean(rawAlerts.onlyWithRoom),
          alertedKeys: prunedAlertKeys
        },
        studentProfile: normalizeStudentProfile(raw.studentProfile),
        subjectNotes: remappedNotes,
        flashcards: normalizeFlashcards(raw.flashcards, remap),
        savedVideos: normalizeSavedVideos(raw.savedVideos, remap),
        holidays: normalizeHolidays(raw.holidays),
        studyTools: normalizeStudyTools(raw.studyTools),
        dailyChecklist: Array.isArray(raw.dailyChecklist)
          ? raw.dailyChecklist.slice(0, 60).map(item => ({
              id: safeId(item && item.id),
              text: String((item && item.text) || '').trim().slice(0, 140),
              done: Boolean(item && item.done),
              dateISO: String((item && item.dateISO) || todayISO)
            })).filter(i => i.text)
          : [],
        syncChangelog: normalizeSyncChangelog(raw.syncChangelog),
        even3Certificates: normalizeEven3Certificates(raw.even3Certificates),
        even3HoursGoal: normalizeEven3HoursGoal(raw.even3HoursGoal),
        even3Email: normalizeEven3Email(raw.even3Email),
        notifications: Array.isArray(raw.notifications) ? raw.notifications.slice(0, 40).map(n => ({
          id: safeId(n.id),
          kind: ['suap', 'moodle', 'weekly', 'fcm'].includes(n.kind) ? n.kind : 'suap',
          title: String(n.title || 'Atualização'),
          body: String(n.body || ''),
          tab: ['overview', 'suap', 'schedule', 'moodle', 'options'].includes(n.tab)
            ? n.tab
            : (n.tab === 'extra' ? 'options' : 'overview'),
          at: String(n.at || new Date().toISOString()),
          read: Boolean(n.read)
        })) : [],
        avaGrades: normalizeAvaGrades(raw.avaGrades, remap),
        subjects,
        schedule: Array.isArray(raw.schedule)
          ? sortScheduleSlots(raw.schedule.map(sl => normalizeScheduleSlot(sl, remap)).filter(Boolean))
          : [],
        tasks: Array.isArray(raw.tasks) ? raw.tasks.map(t => ({
          id: safeId(t.id),
          uidIcs: String(t.uidIcs || ''),
          title: String(t.title || 'Tarefa').trim(),
          source: t.source === 'moodle' ? 'moodle' : 'extra',
          category: String(t.category || (t.source === 'moodle' ? 'Moodle' : 'Prova Presencial')),
          subjectId: t.subjectId ? (remap[String(t.subjectId)] || safeId(t.subjectId)) : '',
          dueDate: t.dueDate || addDaysISO(3),
          priority: ['alta', 'media', 'baixa'].includes(t.priority) ? t.priority : 'media',
          status: ['todo', 'doing', 'done'].includes(t.status) ? t.status : 'todo',
          description: String(t.description || ''),
          subtasks: Array.isArray(t.subtasks) ? t.subtasks.map(sb => ({
            id: safeId(sb.id),
            text: String(sb.text || '').trim(),
            done: Boolean(sb.done)
          })).filter(sb => sb.text) : []
        })) : []
      };
    }

    function loadState() {
      const saved = SafeStorage.get(STORAGE_KEY);
      if (!saved) {
        const init = createInitialState();
        SafeStorage.set(STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      try {
        const parsed = JSON.parse(saved);
        const hadLegacyAvaItems = Array.isArray(parsed?.subjects) && parsed.subjects.some(s =>
          Array.isArray(s?.stages) && s.stages.some(st =>
            Array.isArray(st?.items) && st.items.some(isLegacyAvaStageItem)
          )
        );
        const hadNoBellPreset = !parsed?.config?.bellPreset;
        const normalized = normalizeState(parsed);
        let migratedSchedule = false;
        if (hadNoBellPreset && Array.isArray(normalized.schedule) && normalized.schedule.length > 0) {
          normalized.schedule = remapScheduleSlotsToPreset(normalized.schedule, 'ifmg_0730', normalized.config.bellPreset);
          migratedSchedule = true;
        }
        if (hadLegacyAvaItems || migratedSchedule) {
          SafeStorage.set(STORAGE_KEY, JSON.stringify(normalized));
        }
        return normalized;
      }
      catch (e) { return createInitialState(); }
    }

    let state = loadState();
    let editingDashAbsence = false;
    let editingSuapAbsence = false;
    let modalSubtasksDraft = [];

    function saveState(opts = {}) {
      if (!opts.fromRemote && (typeof suppressCloudAutoPush === 'undefined' || !suppressCloudAutoPush)) {
        state.workspaceUpdatedAt = new Date().toISOString();
        if (!opts.skipEditCounter) {
          state.editsSinceBackup = Math.min(9999, (Number(state.editsSinceBackup) || 0) + 1);
        }
      }
      SafeStorage.set(STORAGE_KEY, JSON.stringify(state));
      if (typeof scheduleAutoCloudWorkspaceSync === 'function') {
        scheduleAutoCloudWorkspaceSync();
      }
    }

    function getAbsenceMeta() {
      const pct = Math.max(0, Math.min(100, Number(state.absencePct) || 0));
      const presencePct = Math.max(0, Math.round((100 - pct) * 100) / 100);
      const limit = Number(state.config.absenceLimit) || 25;
      const barPct = Math.min(100, (pct / limit) * 100);
      const remaining = Math.round((limit - pct) * 100) / 100;

      let textClass = 'text-emerald-500';
      let barClass = 'bg-emerald-500';
      let strokeColor = '#10b981';
      let badgeClass = 'bg-emerald-500/15 text-emerald-500';
      let statusLabel = 'Frequência Segura';

      if (pct >= 20) {
        textClass = 'text-rose-500';
        barClass = 'bg-rose-500';
        strokeColor = '#f43f5e';
        badgeClass = 'bg-rose-500/15 text-rose-500';
        statusLabel = 'Risco Crítico';
      } else if (pct >= 15) {
        textClass = 'text-amber-500';
        barClass = 'bg-amber-500';
        strokeColor = '#f59e0b';
        badgeClass = 'bg-amber-500/15 text-amber-500';
        statusLabel = 'Atenção';
      }

      return { pct, presencePct, limit, barPct, remaining, textClass, barClass, strokeColor, badgeClass, statusLabel };
    }

    function getSubjectNameById(id) {
      if (!id) return '';
      return state.subjects.find(s => s.id === id)?.name || '';
    }

    /* =========================================================================
       3. TEMA, NAVEGAÇÃO E SINCRONIZAÇÃO GLOBAL
       ========================================================================= */
    function applyAppearance() {
      const accent = ACCENT_COLOR_KEYS.includes(state.accentColor) ? state.accentColor : 'teal';
      const scale = FONT_SCALE_KEYS.includes(state.fontScale) ? state.fontScale : 'md';
      document.documentElement.dataset.accent = accent;
      document.documentElement.dataset.fontScale = scale;
      applyGlassEffect();
      syncAppearanceControlsUI();
    }

    function applyGlassEffect() {
      const active = Boolean(state.glassEffect);
      document.documentElement.classList.toggle('glass-effect', active);
      const settingsBtn = document.getElementById('glass-toggle-btn');
      if (settingsBtn) {
        settingsBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
        settingsBtn.classList.toggle('privacy-btn-active', active);
      }
      const optBtn = document.getElementById('opt-glass-btn');
      if (optBtn) optBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      const optMeta = document.getElementById('opt-meta-glass');
      if (optMeta) {
        optMeta.textContent = active ? 'Ativo' : '';
        optMeta.className = 'text-[10px] font-mono tabular-nums shrink-0 ' + (active ? 'text-teal-500 font-bold' : 'text-muted');
      }
      const mobBtn = document.getElementById('opt-mobile-glass-btn');
      if (mobBtn) {
        mobBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
        mobBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ' +
          (active ? 'bg-teal-600 text-white' : 'text-muted hover:text-[var(--text-main)]');
      }
    }

    function toggleGlassEffect(forceVal) {
      state.glassEffect = typeof forceVal === 'boolean' ? forceVal : !state.glassEffect;
      hapticTap(10);
      saveState();
      applyGlassEffect();
      showToast(
        state.glassEffect ? 'Efeito Vidro ativado.' : 'Efeito Vidro desativado.',
        'info'
      );
    }

    function syncAppearanceControlsUI() {
      const accent = ACCENT_COLOR_KEYS.includes(state.accentColor) ? state.accentColor : 'teal';
      const scale = FONT_SCALE_KEYS.includes(state.fontScale) ? state.fontScale : 'md';
      document.querySelectorAll('.accent-opt-btn').forEach(btn => {
        const active = btn.dataset.accentOpt === accent;
        btn.classList.toggle('ring-2', active);
        btn.classList.toggle('ring-offset-2', active);
        btn.classList.toggle('ring-white', active);
        btn.classList.toggle('scale-110', active);
      });
      document.querySelectorAll('.font-opt-btn').forEach(btn => {
        const active = btn.dataset.fontOpt === scale;
        btn.className = 'font-opt-btn px-2.5 py-1 rounded-md text-[11px] transition ' +
          (active ? 'bg-teal-600 text-white font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });
    }

    function setAccentColor(colorKey) {
      state.accentColor = ACCENT_COLOR_KEYS.includes(colorKey) ? colorKey : 'teal';
      saveState();
      applyAppearance();
    }

    function setFontScale(scaleKey) {
      state.fontScale = FONT_SCALE_KEYS.includes(scaleKey) ? scaleKey : 'md';
      saveState();
      applyAppearance();
    }

    const systemThemeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (systemThemeMedia) {
      const onSysThemeChange = () => { if (state && state.theme === 'system') applyTheme(); };
      if (typeof systemThemeMedia.addEventListener === 'function') systemThemeMedia.addEventListener('change', onSysThemeChange);
      else if (typeof systemThemeMedia.addListener === 'function') systemThemeMedia.addListener(onSysThemeChange);
    }

    function isResolvedDarkTheme() {
      if (state.theme === 'system') {
        return systemThemeMedia ? systemThemeMedia.matches : true;
      }
      return state.theme !== 'light';
    }

    function applyTheme() {
      const dark = isResolvedDarkTheme();
      document.documentElement.classList.toggle('dark', dark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute('content', dark ? '#0a0c10' : '#fafafa');
      const iconEl = document.getElementById('theme-icon');
      const labelEl = document.getElementById('theme-label');
      if (labelEl) {
        labelEl.textContent = state.theme === 'system' ? 'Sistema' : (state.theme === 'light' ? 'Claro' : 'Escuro');
      }
      if (iconEl) {
        if (state.theme === 'system') {
          iconEl.innerHTML = '<svg class="w-4 h-4 text-teal-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16" x2="12" y2="20"/></svg>';
        } else {
          iconEl.innerHTML = dark
            ? '<svg class="w-4 h-4 text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>'
            : '<svg class="w-4 h-4 text-slate-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
        }
      }
      applyAppearance();
    }

    function toggleTheme() {
      const order = ['dark', 'light', 'system'];
      const curIdx = order.indexOf(state.theme);
      state.theme = order[(curIdx + 1) % order.length];
      hapticTap(10);
      saveState();
      applyTheme();
      const label = state.theme === 'system' ? 'Tema automático (segue o celular).' : (state.theme === 'light' ? 'Tema claro.' : 'Tema escuro.');
      showToast(label, 'info', { duration: 2000 });
    }

    function applyPrivacyMode() {
      const active = Boolean(state.privacyMode);
      document.documentElement.classList.toggle('privacy-mode', active);
      const btn = document.getElementById('privacy-toggle-btn');
      const iconEl = document.getElementById('privacy-icon');
      if (btn) {
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.classList.toggle('privacy-btn-active', active);
        btn.title = active
          ? 'Modo Privacidade ATIVO — clique para mostrar notas (Alt+P)'
          : 'Modo Privacidade: ocultar notas, médias e faltas (Alt+P)';
      }
      if (iconEl) {
        iconEl.innerHTML = active
          ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
          : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
      }
      const optMeta = document.getElementById('opt-meta-privacy');
      if (optMeta) {
        optMeta.textContent = active ? 'Ativado' : 'Desativado';
        optMeta.className = 'text-[10px] font-mono tabular-nums ' + (active ? 'text-teal-500 font-bold' : 'text-muted');
      }
    }

    function togglePrivacyMode(forceVal) {
      state.privacyMode = typeof forceVal === 'boolean' ? forceVal : !state.privacyMode;
      hapticTap(10);
      saveState();
      applyPrivacyMode();
      showToast(
        state.privacyMode
          ? 'Modo Privacidade ativado — notas, faltas e matrícula ocultas.'
          : 'Modo Privacidade desativado.',
        'info'
      );
    }

    function recordSyncDiffBatch(source, sourceLabel, entries) {
      state.lastSyncCheckedAt = new Date().toISOString();
      if (!Array.isArray(entries) || entries.length === 0) return;
      if (!Array.isArray(state.syncChangelog)) state.syncChangelog = [];
      state.syncChangelog.unshift({
        id: uid(),
        at: new Date().toISOString(),
        source: source === 'moodle' ? 'moodle' : 'suap',
        sourceLabel: String(sourceLabel || (source === 'moodle' ? 'Moodle (AVA)' : 'SUAP')),
        seen: false,
        entries: entries.slice(0, 40)
      });
      if (state.syncChangelog.length > 15) state.syncChangelog = state.syncChangelog.slice(0, 15);
    }

    function syncHeaderAndBadges() {
      const suapUrl = normalizeUrl(state.config.suapUrl, 'https://suap.ifmg.edu.br/accounts/login/?next=/');
      const moodleUrl = normalizeUrl(state.config.moodleUrl, 'https://ava.betim.ifmg.edu.br/moodle/');
      const hdrSuap = document.getElementById('header-link-suap');
      if (hdrSuap) hdrSuap.href = suapUrl;
      const hdrMoodle = document.getElementById('header-link-moodle');
      if (hdrMoodle) hdrMoodle.href = moodleUrl;

      const mInput = document.getElementById('moodle-url-input');
      if (mInput && document.activeElement !== mInput) mInput.value = moodleUrl;
      const mOpen = document.getElementById('moodle-open-btn');
      if (mOpen) mOpen.href = moodleUrl;

      const subEl = document.getElementById('header-student-subtitle');
      if (subEl) {
        subEl.textContent = state.studentInfo || '';
      }

      const moodlePending = state.tasks.filter(t => t.source === 'moodle' && isTaskPendingActive(t)).length;
      const suapBadge = document.getElementById('badge-tab-suap');
      if (suapBadge) {
        suapBadge.textContent = String(state.subjects.length);
        suapBadge.classList.toggle('hidden', state.subjects.length === 0);
      }
      const schedBadge = document.getElementById('badge-tab-schedule');
      if (schedBadge) {
        const schedLen = (state.schedule || []).length;
        schedBadge.textContent = String(schedLen);
        schedBadge.classList.toggle('hidden', schedLen === 0);
      }
      const moodleBadge = document.getElementById('badge-tab-moodle');
      if (moodleBadge) {
        moodleBadge.textContent = String(moodlePending);
        moodleBadge.classList.toggle('hidden', moodlePending === 0);
      }

      const mobBadge = document.getElementById('badge-mob-moodle');
      if (mobBadge) {
        mobBadge.textContent = String(moodlePending);
        mobBadge.classList.toggle('hidden', moodlePending === 0);
      }

      // Bolinha de contador no ícone da tela inicial (App Badging API)
      try {
        if (typeof navigator.setAppBadge === 'function') {
          if (moodlePending > 0) navigator.setAppBadge(moodlePending).catch(() => {});
          else if (typeof navigator.clearAppBadge === 'function') navigator.clearAppBadge().catch(() => {});
        }
      } catch (_) {}

      const unreadNotifs = (state.notifications || []).filter(n => !n.read).length;
      const notifBadge = document.getElementById('notif-unread-badge');
      if (notifBadge) {
        notifBadge.textContent = unreadNotifs > 9 ? '9+' : String(unreadNotifs);
        notifBadge.classList.toggle('hidden', unreadNotifs === 0);
        notifBadge.classList.toggle('inline-flex', unreadNotifs > 0);
      }
    }

    const MAIN_TAB_ORDER = ['overview', 'suap', 'schedule', 'moodle', 'options'];
    const tabScrollPositions = {};
    let hasSwitchedTabOnce = false;

    function switchTab(tab, opts = {}) {
      const normalized = tab === 'extra' ? 'options' : tab;
      const validTab = MAIN_TAB_ORDER.includes(normalized) ? normalized : 'overview';
      const prevTab = state.activeTab;

      // Tocar na aba já aberta sobe suavemente para o topo (comportamento nativo mobile)
      if (hasSwitchedTabOnce && prevTab === validTab && !opts.forceRender && !opts.swipeDirection) {
        if (window.scrollY > 12) {
          hapticTap(6);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      if (hasSwitchedTabOnce && prevTab && prevTab !== validTab) {
        tabScrollPositions[prevTab] = window.scrollY;
        if (!opts.swipeDirection) hapticTap(6);
      }
      hasSwitchedTabOnce = true;

      state.activeTab = validTab;
      saveState();
      MAIN_TAB_ORDER.forEach(t => {
        const sec = document.getElementById('tab-' + t);
        if (!sec) return;
        const isCurrent = t === validTab;
        sec.classList.toggle('hidden', !isCurrent);
        sec.classList.remove('animate-swipe-right', 'animate-swipe-left');
        if (isCurrent) {
          if (opts && opts.swipeDirection === 'next') {
            sec.classList.remove('animate-view');
            void sec.offsetWidth;
            sec.classList.add('animate-swipe-right');
          } else if (opts && opts.swipeDirection === 'prev') {
            sec.classList.remove('animate-view');
            void sec.offsetWidth;
            sec.classList.add('animate-swipe-left');
          } else if (!sec.classList.contains('animate-view')) {
            sec.classList.add('animate-view');
          }
        }
      });
      document.querySelectorAll('.nav-tab').forEach(btn => {
        const active = btn.dataset.tab === validTab;
        btn.className = 'nav-tab inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap shrink-0 transition ' +
          (active ? 'bg-[var(--bg-hover)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });
      document.querySelectorAll('.mob-nav-tab').forEach(btn => {
        const active = btn.dataset.mobTab === validTab;
        btn.dataset.active = active ? 'true' : 'false';
        btn.className = 'mob-nav-tab relative flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] transition ' +
          (active ? 'text-teal-500 font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });
      renderAll();
      if (prevTab && prevTab !== validTab) {
        const savedY = tabScrollPositions[validTab] || 0;
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedY, behavior: 'instant' });
        });
      }
    }

    function initTabSwipeNavigation() {
      let startX = 0;
      let startY = 0;
      let lastX = 0;
      let lastY = 0;
      let startTime = 0;
      let tracking = false;
      let lockMode = null; // 'horizontal' | 'vertical'
      let activeSectionEl = null;

      const isAnyModalOpen = () => {
        const modals = document.querySelectorAll('.fixed.inset-0[id^="modal-"]');
        for (const m of modals) {
          if (!m.classList.contains('hidden')) return true;
        }
        return false;
      };

      const shouldIgnoreSwipeTarget = (target) => {
        if (!target || !(target instanceof Element)) return true;
        if (target.closest('header, nav, [role="dialog"], .fixed.inset-0[id^="modal-"], .swipe-task-row, input, textarea, select, [contenteditable="true"]')) {
          return true;
        }
        let el = target;
        while (el && el !== document.body && el !== document.documentElement) {
          if (el.scrollWidth > el.clientWidth + 4) {
            const ox = getComputedStyle(el).overflowX;
            if (ox === 'auto' || ox === 'scroll') return true;
          }
          el = el.parentElement;
        }
        return false;
      };

      const clearDragStyle = (el, smooth) => {
        if (!el) return;
        if (smooth) {
          el.style.transition = 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1)';
          el.style.transform = '';
          setTimeout(() => {
            el.style.transition = '';
            el.style.willChange = '';
          }, 200);
        } else {
          el.style.transition = '';
          el.style.transform = '';
          el.style.willChange = '';
        }
      };

      document.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) {
          tracking = false;
          return;
        }
        if (isAnyModalOpen()) {
          tracking = false;
          return;
        }
        const t = e.touches[0];
        if (t.clientX < 16 || t.clientX > window.innerWidth - 16) {
          tracking = false;
          return;
        }
        if (shouldIgnoreSwipeTarget(e.target)) {
          tracking = false;
          return;
        }
        startX = lastX = t.clientX;
        startY = lastY = t.clientY;
        startTime = Date.now();
        lockMode = null;
        tracking = true;
        activeSectionEl = document.getElementById('tab-' + (state.activeTab || 'overview'));
      }, { passive: true });

      document.addEventListener('touchmove', (e) => {
        if (!tracking || !e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        lastX = t.clientX;
        lastY = t.clientY;
        const dx = lastX - startX;
        const dy = lastY - startY;

        if (!lockMode) {
          if (Math.hypot(dx, dy) < 12) return;
          if (Math.abs(dx) > Math.abs(dy) * 1.25) {
            lockMode = 'horizontal';
          } else {
            lockMode = 'vertical';
            tracking = false;
            return;
          }
        }

        if (lockMode === 'horizontal' && activeSectionEl) {
          const curIdx = MAIN_TAB_ORDER.indexOf(state.activeTab || 'overview');
          const atEdge = (curIdx <= 0 && dx > 0) || (curIdx >= MAIN_TAB_ORDER.length - 1 && dx < 0);
          const damped = atEdge
            ? Math.max(-14, Math.min(14, dx * 0.08))
            : Math.max(-42, Math.min(42, dx * 0.22));
          activeSectionEl.style.willChange = 'transform';
          activeSectionEl.style.transition = 'none';
          activeSectionEl.style.transform = `translate3d(${damped.toFixed(1)}px, 0, 0)`;
        }
      }, { passive: true });

      const finishTouch = (cancelled) => {
        if (!tracking) return;
        const el = activeSectionEl;
        const wasHorizontal = lockMode === 'horizontal';
        const dx = lastX - startX;
        const dy = lastY - startY;
        const dt = Math.max(1, Date.now() - startTime);
        tracking = false;
        lockMode = null;
        activeSectionEl = null;

        if (!wasHorizontal || cancelled || isAnyModalOpen()) {
          clearDragStyle(el, true);
          return;
        }

        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        const velocity = absX / dt;
        const shouldSwitch = (absX >= 62 || (absX >= 38 && velocity >= 0.32)) && absX > absY * 1.35 && dt < 750;

        if (!shouldSwitch) {
          clearDragStyle(el, true);
          return;
        }

        const curIdx = MAIN_TAB_ORDER.indexOf(state.activeTab || 'overview');
        const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
        if (nextIdx < 0 || nextIdx >= MAIN_TAB_ORDER.length) {
          clearDragStyle(el, true);
          return;
        }

        clearDragStyle(el, false);
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (_) {}
        switchTab(MAIN_TAB_ORDER[nextIdx], { swipeDirection: dx < 0 ? 'next' : 'prev' });
      };

      document.addEventListener('touchend', () => finishTouch(false), { passive: true });
      document.addEventListener('touchcancel', () => finishTouch(true), { passive: true });
    }

    // Bottom Sheet: arrastar modal para baixo no celular para fechar
    function initMobileBottomSheetDrag() {
      let sheetModal = null;
      let sheetCard = null;
      let startY = 0;
      let lastY = 0;
      let dragging = false;

      document.addEventListener('touchstart', (e) => {
        if (window.innerWidth >= 640 || !e.touches || e.touches.length !== 1) return;
        const target = e.target;
        if (!target || !(target instanceof Element)) return;
        if (target.closest('input, textarea, select')) return;
        const modal = target.closest('.fixed.inset-0[id^="modal-"]:not(#modal-global-search):not(#modal-confirm)');
        if (!modal || modal.classList.contains('hidden')) return;
        const card = modal.querySelector(':scope > .surface-card');
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const touchY = e.touches[0].clientY;
        const nearHandle = touchY - rect.top <= 52;
        const atScrollTop = card.scrollTop <= 2;
        if (!nearHandle && !atScrollTop) return;
        sheetModal = modal;
        sheetCard = card;
        startY = lastY = touchY;
        dragging = true;
      }, { passive: true });

      document.addEventListener('touchmove', (e) => {
        if (!dragging || !sheetCard || !e.touches || e.touches.length !== 1) return;
        lastY = e.touches[0].clientY;
        const dy = lastY - startY;
        if (dy <= 0) {
          if (dy < -10) {
            sheetCard.style.transform = '';
            dragging = false;
          }
          return;
        }
        sheetCard.style.transition = 'none';
        sheetCard.style.transform = `translate3d(0, ${Math.min(260, dy * 0.85).toFixed(1)}px, 0)`;
      }, { passive: true });

      const endSheetDrag = () => {
        if (!dragging || !sheetCard || !sheetModal) return;
        const dy = lastY - startY;
        const card = sheetCard;
        const modalId = sheetModal.id;
        dragging = false;
        sheetCard = null;
        sheetModal = null;
        if (dy >= 95) {
          hapticTap(10);
          card.style.transition = 'transform 0.16s ease-in';
          card.style.transform = 'translate3d(0, 100%, 0)';
          setTimeout(() => {
            closeModal(modalId);
            card.style.transition = '';
            card.style.transform = '';
          }, 150);
        } else {
          card.style.transition = 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1)';
          card.style.transform = '';
          setTimeout(() => { card.style.transition = ''; }, 200);
        }
      };

      document.addEventListener('touchend', endSheetDrag, { passive: true });
      document.addEventListener('touchcancel', endSheetDrag, { passive: true });
    }

    // Pull-to-refresh discreto no topo da tela
    function initPullToRefresh() {
      const ind = document.getElementById('ptr-indicator');
      const spin = document.getElementById('ptr-spinner');
      const lbl = document.getElementById('ptr-label');
      if (!ind || !spin || !lbl) return;
      let startY = 0;
      let startX = 0;
      let pullDy = 0;
      let active = false;
      let refreshing = false;

      const hideIndicator = () => {
        ind.style.opacity = '0';
        ind.style.transform = 'translate(-50%, -140%)';
        spin.classList.remove('animate-spin');
      };

      document.addEventListener('touchstart', (e) => {
        if (refreshing || window.scrollY > 2 || !e.touches || e.touches.length !== 1) return;
        if (document.documentElement.classList.contains('modal-open')) return;
        const target = e.target;
        if (target instanceof Element && target.closest('header, nav, input, textarea, select')) return;
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        pullDy = 0;
        active = true;
      }, { passive: true });

      document.addEventListener('touchmove', (e) => {
        if (!active || refreshing || !e.touches || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - startY;
        const dx = Math.abs(e.touches[0].clientX - startX);
        if (dy <= 0 || window.scrollY > 2 || dx > dy * 0.9) {
          if (pullDy > 0) hideIndicator();
          pullDy = 0;
          if (dy < -8 || dx > 24) active = false;
          return;
        }
        pullDy = Math.min(110, dy * 0.55);
        if (pullDy > 14) {
          const pct = Math.min(1, pullDy / 72);
          ind.style.opacity = String(pct.toFixed(2));
          ind.style.transform = `translate(-50%, ${Math.round(-28 + pullDy * 0.42)}px)`;
          spin.style.transform = `rotate(${Math.round(pct * 270)}deg)`;
          lbl.textContent = pullDy >= 72 ? 'Solte para atualizar' : 'Puxe para atualizar';
        }
      }, { passive: true });

      document.addEventListener('touchend', async () => {
        if (!active) return;
        active = false;
        if (pullDy < 72) {
          hideIndicator();
          return;
        }
        refreshing = true;
        hapticTap(12);
        ind.style.opacity = '1';
        ind.style.transform = 'translate(-50%, 6px)';
        spin.style.transform = '';
        spin.classList.add('animate-spin');
        lbl.textContent = 'Atualizando...';
        try {
          if (!navigator.onLine) {
            showToast('Sem internet — exibindo dados salvos.', 'warn');
          } else if (state.activeTab === 'moodle' && getSessionToken('ava')) {
            await syncAvaWithSession({ silent: false }).catch(() => {});
          } else if (state.activeTab === 'schedule' && getSessionToken('suap')) {
            await syncScheduleFromSuap({ manual: true }).catch(() => {});
          } else if (getSessionToken('suap')) {
            await syncSuapWithSession().catch(() => {});
          } else if (getSessionToken('ava')) {
            await syncAvaWithSession({ silent: false }).catch(() => {});
          } else {
            renderAll();
            showToast('Tela atualizada.', 'info', { duration: 1800 });
          }
        } finally {
          setTimeout(() => {
            hideIndicator();
            refreshing = false;
          }, 350);
        }
      }, { passive: true });
    }

    // Recolher teclado mobile ao rolar resultados de busca
    function initMobileKeyboardDismissOnScroll() {
      let touchY = 0;
      document.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 1) touchY = e.touches[0].clientY;
      }, { passive: true });
      document.addEventListener('touchmove', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const activeEl = document.activeElement;
        if (!activeEl || !['suap-search', 'moodle-search', 'moodle-grades-search', 'moodle-extra-search'].includes(activeEl.id)) return;
        if (Math.abs(e.touches[0].clientY - touchY) > 18) {
          activeEl.blur();
        }
      }, { passive: true });
    }

    // Segurar o dedo (Long-press) em itens com data-copy-text para copiar rápido
    function initLongPressCopy() {
      let timer = null;
      let startX = 0;
      let startY = 0;
      const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
      document.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const target = e.target instanceof Element ? e.target.closest('[data-copy-text]') : null;
        if (!target) return;
        const text = String(target.getAttribute('data-copy-text') || '').trim();
        if (!text) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        cancel();
        timer = setTimeout(() => {
          timer = null;
          hapticTap(14);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
              showToast(`Copiado: ${text.slice(0, 48)}`, 'success', { duration: 2200 });
            }).catch(() => {});
          }
        }, 520);
      }, { passive: true });
      document.addEventListener('touchmove', (e) => {
        if (!timer || !e.touches || e.touches.length !== 1) return;
        if (Math.hypot(e.touches[0].clientX - startX, e.touches[0].clientY - startY) > 12) cancel();
      }, { passive: true });
      document.addEventListener('touchend', cancel, { passive: true });
      document.addEventListener('touchcancel', cancel, { passive: true });
    }

    // Wake Lock: manter a tela acesa enquanto lê no Caderno ou Estudos
    let activeWakeLock = null;
    let wakeLockWanted = false;

    function syncWakeLockUI() {
      const btn = document.getElementById('wake-lock-btn');
      const lbl = document.getElementById('wake-lock-label');
      if (!btn) return;
      const showHere = (activeToolPanel === 'notes' || activeToolPanel === 'study-ai') && ('wakeLock' in navigator);
      btn.classList.toggle('hidden', !showHere);
      btn.classList.toggle('inline-flex', showHere);
      btn.setAttribute('aria-pressed', wakeLockWanted ? 'true' : 'false');
      btn.classList.toggle('text-teal-500', wakeLockWanted);
      btn.classList.toggle('text-muted', !wakeLockWanted);
      if (lbl) lbl.textContent = wakeLockWanted ? 'Tela acesa ✓' : 'Tela acesa';
    }

    async function acquireWakeLockIfWanted() {
      if (!wakeLockWanted || !('wakeLock' in navigator)) return;
      try {
        activeWakeLock = await navigator.wakeLock.request('screen');
        activeWakeLock.addEventListener('release', () => { activeWakeLock = null; });
      } catch (_) {}
    }

    async function toggleScreenWakeLock() {
      if (!('wakeLock' in navigator)) {
        showToast('Seu navegador não suporta manter a tela acesa.', 'info');
        return;
      }
      wakeLockWanted = !wakeLockWanted;
      hapticTap(10);
      if (wakeLockWanted) {
        await acquireWakeLockIfWanted();
        showToast('Tela mantida acesa enquanto você estuda.', 'success', { duration: 2400 });
      } else {
        try { if (activeWakeLock) await activeWakeLock.release(); } catch (_) {}
        activeWakeLock = null;
        showToast('Bloqueio normal da tela restaurado.', 'info', { duration: 2000 });
      }
      syncWakeLockUI();
    }

    // Compartilhar grade horária via folha nativa do celular (ou copiar no PC)
    async function shareScheduleFormatted() {
      const slots = sortScheduleSlots(state.schedule || []);
      if (!slots.length) {
        showToast('Nenhuma aula cadastrada para compartilhar.', 'info');
        return;
      }
      const dayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
      const lines = ['📚 Meus Horários — Radar do Estudante'];
      [1, 2, 3, 4, 5, 6].forEach(d => {
        const daySlots = slots.filter(s => Number(s.day) === d);
        if (!daySlots.length) return;
        lines.push(`\n${dayNames[d]}:`);
        daySlots.forEach(s => {
          const room = s.room ? ` (${s.room})` : '';
          lines.push(`• ${s.start}–${s.end} · ${s.subject}${room}`);
        });
      });
      const text = lines.join('\n');
      hapticTap(10);
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Meus Horários', text });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          showToast('Grade horária copiada para colar no WhatsApp!', 'success');
          return;
        } catch (_) {}
      }
      showToast('Não foi possível compartilhar agora.', 'warn');
    }

    // Offline banner + Atualização automática de nova versão do PWA
    let waitingPwaWorker = null;
    function showPwaUpdateBanner(worker) {
      waitingPwaWorker = worker || waitingPwaWorker;
      const el = document.getElementById('pwa-update-banner');
      if (el) {
        el.classList.remove('hidden');
        el.classList.add('inline-flex');
      }
    }
    function dismissPwaUpdateBanner() {
      const el = document.getElementById('pwa-update-banner');
      if (el) {
        el.classList.add('hidden');
        el.classList.remove('inline-flex');
      }
    }
    function applyPwaUpdateNow() {
      hapticTap(12);
      dismissPwaUpdateBanner();
      if (waitingPwaWorker) {
        try { waitingPwaWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (_) {}
      } else {
        location.reload();
      }
    }
    function syncOfflineBanner() {
      const el = document.getElementById('offline-banner');
      if (!el) return;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      el.classList.toggle('hidden', !offline);
      el.classList.toggle('inline-flex', offline);
    }
    function initOfflineAndPwaUpdateWatchers() {
      syncOfflineBanner();
      window.addEventListener('offline', () => syncOfflineBanner());
      window.addEventListener('online', () => {
        syncOfflineBanner();
        showToast('Conexão restabelecida!', 'success', { duration: 2200 });
      });
    }

    function populateSubjectSelects() {
      const baseOpts = ['<option value="">Sem disciplina</option>'].concat(
        state.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`)
      ).join('');
      const schedOpts = ['<option value="">Sem vínculo / Digitar livre</option>'].concat(
        state.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`)
      ).join('');
      const filterOpts = ['<option value="all">Disciplina: Todas</option>'].concat(
        state.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`)
      ).join('');

      ['ex-subject', 'edit-task-subject'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const prev = el.value;
        el.innerHTML = baseOpts;
        el.value = state.subjects.some(s => s.id === prev) ? prev : '';
      });

      const schedSel = document.getElementById('sched-subject-select');
      if (schedSel) {
        const prev = schedSel.value;
        schedSel.innerHTML = schedOpts;
        schedSel.value = state.subjects.some(s => s.id === prev) ? prev : '';
      }

      const filt = document.getElementById('ex-filter-subject');
      if (filt) {
        const prev = filt.value || 'all';
        filt.innerHTML = filterOpts;
        filt.value = state.subjects.some(s => s.id === prev) ? prev : 'all';
      }
    }

    function renderAll() {
      applyTheme();
      applyPrivacyMode();
      syncHeaderAndBadges();
      populateSubjectSelects();
      const active = state.activeTab || 'overview';
      if (active === 'overview') {
        renderOverviewTab();
      } else if (active === 'suap') {
        renderSuapTab();
      } else if (active === 'schedule') {
        renderScheduleTab();
      } else if (active === 'moodle') {
        renderMoodleTab();
      } else if (active === 'options') {
        updateOptionsMenuMeta();
        renderActiveToolPanel();
      }
    }

    /* =========================================================================
       5. ABA 1: VISÃO GERAL INTERATIVA
       ========================================================================= */
    function toggleDashAbsenceEdit(open) {
      editingDashAbsence = open;
      renderOverviewTab();
      if (open) setTimeout(() => document.getElementById('dash-abs-input')?.focus(), 30);
    }

    function saveDashAbsenceEdit(ev) {
      ev.preventDefault();
      const val = parseNumOrNull(document.getElementById('dash-abs-input')?.value);
      if (val === null || val > 100) {
        showToast('Digite uma porcentagem válida entre 0 e 100.', 'warn');
        return;
      }
      state.absencePct = val;
      editingDashAbsence = false;
      saveState();
      renderAll();
      showToast(`% de Faltas Geral atualizada para ${formatCompactBR(val)}%!`, 'success');
    }

    function setOverviewFilter(filter) {
      state.overviewFilter = filter;
      saveState();
      renderOverviewTab();
    }

    const taskCompletionUndo = new WeakMap();

    function completeTaskWithUndo(taskId) {
      const task = state.tasks.find(item => item.id === taskId);
      if (!task || task.status === 'done') return;
      const previousStatus = task.status;
      const completion = {};
      taskCompletionUndo.set(task, completion);
      task.status = 'done';
      hapticTap(12);
      saveState();
      renderAll();
      showToast('Entrega concluída.', 'success', {
        actionLabel: 'Desfazer',
        duration: 8500,
        onAction: () => {
          if (!state.tasks.includes(task) || task.status !== 'done' || taskCompletionUndo.get(task) !== completion) return;
          taskCompletionUndo.delete(task);
          task.status = previousStatus;
          saveState();
          renderAll();
          showToast('Conclusão desfeita.', 'info');
        }
      });
    }

    function toggleTaskDoneQuick(taskId) {
      const task = state.tasks.find(item => item.id === taskId);
      if (!task) return;
      if (task.status !== 'done') {
        completeTaskWithUndo(taskId);
        return;
      }
      taskCompletionUndo.delete(task);
      task.status = 'todo';
      hapticTap(6);
      saveState();
      renderAll();
    }

    function createQuickStudyTaskForSubject(subjectId) {
      const subj = state.subjects.find(s => s.id === subjectId);
      if (!subj) return;
      const missing = Math.max(0, Math.round((state.config.meta - getSubjectTotal(subj)) * 10) / 10);
      state.tasks.push({
        id: uid(),
        title: `Estudar p/ ${subj.name} (buscar ${formatNumBR(missing)} pts)`,
        source: 'extra',
        category: 'Prova Presencial',
        subjectId: subj.id,
        dueDate: addDaysISO(3),
        priority: 'alta',
        status: 'todo',
        description: 'Criada automaticamente pelo Radar de Prioridade.',
        subtasks: [
          { id: uid(), text: 'Revisar conteúdos do trimestre atual', done: false },
          { id: uid(), text: 'Resolver lista de exercícios', done: false }
        ]
      });
      saveState();
      renderAll();
      showToast(`Meta de estudo criada para ${subj.name}!`, 'success');
    }

    function isExamTask(t) {
      if (!t) return false;
      const cat = normalizeText(t.category || '');
      if (/(prova|avalia|exame|simulado|recupera)/.test(cat)) return true;
      const title = normalizeText(t.title || '');
      return /\b(prova|avaliacao|exame|p[123]|simulado|recuperacao|teste)\b/.test(title);
    }

    function detectTodayExams(tasks, nowDate = new Date()) {
      const todayISO = toLocalISO(nowDate);
      return (Array.isArray(tasks) ? tasks : []).filter(t =>
        t && isTaskPendingActive(t) && isExamTask(t) && String(t.dueDate || '') === todayISO
      );
    }

    function computeWeekIntensity(tasks, nowDate = new Date()) {
      const todayMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
      const pending = (Array.isArray(tasks) ? tasks : []).filter(isTaskPendingActive);
      let count = 0;
      let examCount = 0;
      pending.forEach(t => {
        if (!t.dueDate) return;
        const p = String(t.dueDate).split('-').map(Number);
        if (p.length !== 3 || p.some(isNaN)) return;
        const diff = Math.round((new Date(p[0], p[1] - 1, p[2]).getTime() - todayMs) / 86400000);
        if (diff >= 0 && diff <= 6) {
          count += 1;
          if (isExamTask(t)) examCount += 1;
        }
      });
      const score = count + examCount * 2;
      if (score >= 6 || examCount >= 2) {
        return { level: 'intensa', label: 'Semana intensa', count, examCount, toneClass: 'text-rose-500' };
      }
      if (score >= 2 || examCount === 1) {
        return { level: 'moderada', label: 'Semana moderada', count, examCount, toneClass: 'text-amber-500' };
      }
      return { level: 'leve', label: 'Semana leve', count, examCount, toneClass: 'text-muted' };
    }

    function getHolidayForDate(holidays, iso) {
      if (!iso || !Array.isArray(holidays)) return null;
      return holidays.find(h => h && h.dateISO === iso) || null;
    }

    function getNextHoliday(holidays, nowDate = new Date()) {
      if (!Array.isArray(holidays) || !holidays.length) return null;
      const todayISO = toLocalISO(nowDate);
      const todayMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
      const sorted = holidays
        .filter(h => h && h.dateISO && h.dateISO >= todayISO)
        .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
      if (!sorted.length) return null;
      const first = sorted[0];
      const p = first.dateISO.split('-').map(Number);
      const diff = Math.round((new Date(p[0], p[1] - 1, p[2]).getTime() - todayMs) / 86400000);
      return { holiday: first, daysUntil: Math.max(0, diff) };
    }

    function computeStudyFirstToday(appState, nowDate = new Date()) {
      const s = appState || state;
      const meta = Number(s?.config?.meta) || 60;
      const subjects = Array.isArray(s?.subjects) ? s.subjects : [];
      const pending = (Array.isArray(s?.tasks) ? s.tasks : []).filter(isTaskPendingActive);
      const todayMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
      const calcDiff = (iso) => {
        if (!iso) return 999;
        const p = String(iso).split('-').map(Number);
        if (p.length !== 3 || p.some(isNaN)) return 999;
        return Math.round((new Date(p[0], p[1] - 1, p[2]).getTime() - todayMs) / 86400000);
      };

      const candidates = [];

      pending.forEach(t => {
        const diff = calcDiff(t.dueDate);
        const exam = isExamTask(t);
        const subj = t.subjectId ? subjects.find(x => x.id === t.subjectId) : null;
        const missing = subj ? Math.max(0, Math.round((meta - getSubjectTotal(subj)) * 10) / 10) : 0;
        let score = 20;
        if (diff < 0) score += 85;
        else if (diff === 0) score += 95;
        else if (diff <= 2) score += 70;
        else if (diff <= 5) score += 45;
        else if (diff <= 10) score += 25;
        if (exam) score += 35;
        if (missing > 0) score += Math.min(30, missing);

        const dueText = diff < 0 ? `atrasada há ${Math.abs(diff)}d` : (diff === 0 ? 'hoje' : (diff === 1 ? 'amanhã' : `em ${diff}d`));
        const reasonParts = [`${exam ? 'prova' : 'entrega'} ${dueText}`];
        if (subj && missing > 0) reasonParts.push(`faltam ${formatNumBR(missing)} pts`);
        candidates.push({
          score,
          title: subj ? `${subj.name} — ${t.title}` : t.title,
          reason: reasonParts.join(' · '),
          actionType: subj ? 'notes' : 'task',
          targetId: subj ? subj.id : t.id
        });
      });

      subjects.forEach(subj => {
        const missing = Math.round((meta - getSubjectTotal(subj)) * 10) / 10;
        if (missing <= 0) return;
        const score = 30 + Math.min(45, missing);
        candidates.push({
          score,
          title: subj.name,
          reason: `faltam ${formatNumBR(missing)} pts para a meta`,
          actionType: 'subject',
          targetId: subj.id
        });
      });

      if (!candidates.length) return null;
      candidates.sort((a, b) => b.score - a.score);
      return candidates[0];
    }

    function parseChecklistBulkText(rawText) {
      const lines = String(rawText || '').split(/\r?\n/);
      const seen = new Set();
      const out = [];
      for (const line of lines) {
        let cleaned = line.trim();
        if (!cleaned) continue;
        cleaned = cleaned
          .replace(/^[-*•·‣▪▸➤►]+\s*/, '')
          .replace(/^\[[ xX✓✔]?\]\s*/, '')
          .replace(/^\d+[.)\-:]\s+/, '')
          .trim();
        if (!cleaned) continue;
        const clipped = cleaned.slice(0, 140);
        const key = clipped.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clipped);
        if (out.length >= 40) break;
      }
      return out;
    }

    function openNoteForSubjectKey(subjectKey) {
      selectedNoteSubjectKey = subjectKey || 'geral';
      switchTab('options');
      openToolPanel('notes');
    }

    function openHolidaysInSchedule() {
      switchTab('schedule');
      setTimeout(() => {
        const det = document.getElementById('schedule-holidays-details');
        if (det) {
          det.open = true;
          det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 40);
    }

    function renderOverviewExamDayBanner(pendingTasks) {
      const box = document.getElementById('overview-exam-day-banner');
      if (!box) return;
      const exams = detectTodayExams(pendingTasks, new Date());
      if (!exams.length) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }
      const primary = exams[0];
      const subjName = primary.subjectId ? getSubjectNameById(primary.subjectId) : '';
      const extraLabel = exams.length > 1 ? ` (+${exams.length - 1} hoje)` : '';
      const noteKey = primary.subjectId || 'geral';
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="surface-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 border-l-2 border-l-amber-500">
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-semibold text-amber-500">Dia de prova hoje${escapeHTML(extraLabel)}</p>
            <p class="text-xs sm:text-sm font-semibold truncate mt-0.5">
              ${escapeHTML(primary.title)}${subjName ? ` <span class="font-normal text-muted">· ${escapeHTML(subjName)}</span>` : ''}
            </p>
          </div>
          <div class="flex items-center gap-3 shrink-0 text-xs">
            <button type="button" onclick="openNoteForSubjectKey('${escapeHTML(noteKey)}')" class="font-semibold text-teal-500 hover:underline">Abrir resumo</button>
            <button type="button" onclick="toggleTaskDoneQuick('${escapeHTML(primary.id)}')" class="text-muted hover:text-emerald-500 transition">Concluir</button>
          </div>
        </div>`;
    }

    function openStudyForSubject(subjectId, customTopic = '') {
      closeModal('modal-detail');
      const subj = subjectId ? (state.subjects || []).find(s => s.id === subjectId) : null;
      const topic = String(customTopic || (subj ? subj.name : '') || '').trim();
      if (subj) {
        selectedNoteSubjectKey = subj.id;
        studyVideosSubject = subj.id;
        if (typeof studyPomodoroSubject !== 'undefined') studyPomodoroSubject = subj.id;
      }
      studyAiSubTab = 'reader';
      studyAiMode = 'study_qa';
      studyAiFileMeta = null;
      studyAiError = '';
      if (topic) {
        studyAiTextDraft = topic;
      }
      switchTab('options');
      openToolPanel('study-ai');
      if (topic) {
        setTimeout(() => {
          runStudyAiAnalyze();
        }, 40);
      }
    }

    function renderOverviewStudyFirst(pendingTasks) {
      const box = document.getElementById('overview-study-first');
      if (!box) return;
      const rec = computeStudyFirstToday({ ...state, tasks: pendingTasks }, new Date());
      if (!rec) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }
      const onAction = rec.actionType === 'notes'
        ? `openNoteForSubjectKey('${escapeHTML(rec.targetId)}')`
        : (rec.actionType === 'subject'
          ? `openSubjectDetailModal('${escapeHTML(rec.targetId)}')`
          : `openTaskModal('${escapeHTML(rec.targetId)}')`);
      const studySubjId = (rec.actionType === 'subject' || rec.actionType === 'notes') ? rec.targetId : '';
      const studyCall = studySubjId
        ? `openStudyForSubject('${escapeHTML(studySubjId)}')`
        : `openStudyForSubject('', '${escapeHTML(String(rec.title || '').replace(/'/g, ''))}')`;
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="pb-3 mb-1 border-b flex items-center justify-between gap-3" style="border-color: var(--border-subtle);">
          <div class="min-w-0">
            <p class="text-[11px] text-muted">Estudar primeiro hoje</p>
            <p class="text-xs font-semibold truncate mt-0.5">${escapeHTML(rec.title)} <span class="font-normal text-muted">· ${escapeHTML(rec.reason)}</span></p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" onclick="${studyCall}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition whitespace-nowrap">Estudar</button>
            <button type="button" onclick="${onAction}" class="text-[11px] font-semibold text-muted hover:text-teal-500 transition whitespace-nowrap">Ver →</button>
          </div>
        </div>`;
    }

    function taskSubjectFromTitle(title, subjects = state.subjects) {
      const words = value => normalizeText(value).replace(/[^a-z0-9]+/g, ' ').trim();
      const taskTitle = ' ' + words(title) + ' ';
      const candidates = [];
      for (const subject of subjects) {
        const fullName = words(subject.name);
        const baseName = words(String(subject.name || '').replace(/\s+[-–—]\s+(?:(?:turma|grupo)\s+)?(?:[a-z]|\d{1,2}[a-z]?)$/i, ''));
        const phrase = [fullName, baseName].find(name => name.length >= 3 && taskTitle.includes(' ' + name + ' '));
        if (phrase) candidates.push({ id: subject.id, phrase });
      }
      const distinct = candidates.filter(candidate => !candidates.some(other =>
        other.phrase !== candidate.phrase && (' ' + other.phrase + ' ').includes(' ' + candidate.phrase + ' ')));
      return distinct.length === 1 ? distinct[0].id : '';
    }

    function bindTaskSubjectSuggestion(prefix, hasExistingSubject = false) {
      const title = document.getElementById(prefix + '-task-title');
      const picker = document.getElementById(prefix + '-task-subject');
      const hint = document.getElementById(prefix + '-task-subject-hint');
      if (!title || !picker || !hint) return;

      let locked = hasExistingSubject;
      hint.textContent = '';
      picker.onchange = () => {
        locked = true;
        hint.textContent = '';
      };
      title.oninput = () => {
        if (locked) return;
        picker.value = taskSubjectFromTitle(title.value);
        hint.textContent = picker.value ? 'Matéria sugerida pelo título. Você pode trocar.' : '';
      };
    }

    function attachSwipeToComplete(container) {
      if (!container) return;
      container.querySelectorAll('.swipe-task-row[data-swipe-task-id]').forEach(row => {
        if (row.dataset.swipeBound === '1') return;
        row.dataset.swipeBound = '1';
        let gesture = null;
        const clear = () => {
          gesture = null;
          row.classList.remove('task-swiping', 'task-swipe-ready');
          row.style.removeProperty('--task-offset');
        };

        row.addEventListener('pointerdown', event => {
          if (event.pointerType === 'mouse' || !event.isPrimary ||
              event.target.closest('button, a, input, select, textarea, label, [contenteditable], [role="button"]')) return;
          gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
        });
        row.addEventListener('pointermove', event => {
          if (!gesture || event.pointerId !== gesture.id) return;
          const dx = event.clientX - gesture.x;
          const dy = event.clientY - gesture.y;
          if (!gesture.distance && (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) || dx < -12)) {
            clear();
            return;
          }
          if (!gesture.distance && (dx < 12 || dx < Math.abs(dy) * 1.4)) return;
          if (!row.hasPointerCapture(event.pointerId)) row.setPointerCapture(event.pointerId);
          gesture.distance = Math.max(0, Math.min(dx, 110));
          row.classList.add('task-swiping');
          row.classList.toggle('task-swipe-ready', gesture.distance >= 76);
          row.style.setProperty('--task-offset', gesture.distance + 'px');
        });
        row.addEventListener('pointerup', event => {
          if (!gesture || event.pointerId !== gesture.id) return;
          const complete = gesture.distance >= 76;
          clear();
          if (complete) completeTaskWithUndo(row.dataset.swipeTaskId);
        });
        row.addEventListener('pointercancel', clear);
        row.addEventListener('lostpointercapture', clear);
      });
    }

    function openGlobalSearchModal() {
      openModal('modal-global-search');
      const inp = document.getElementById('global-search-input');
      if (inp) {
        inp.value = '';
        renderGlobalSearchResults('');
        setTimeout(() => inp.focus(), 30);
      }
    }

    function renderGlobalSearchResults(query) {
      const box = document.getElementById('global-search-results');
      if (!box) return;
      const q = normalizeText(query || '').trim();
      const hits = [];
      const match = (txt) => !q || normalizeText(txt || '').includes(q);

      (state.subjects || []).forEach(s => {
        if (match(s.name)) {
          hits.push({
            type: 'subject',
            id: s.id,
            kind: 'Matéria',
            title: s.name,
            meta: `${formatNumBR(getSubjectTotal(s))} pts`
          });
        }
      });

      (state.tasks || []).forEach(t => {
        const subjName = t.subjectId ? getSubjectNameById(t.subjectId) : '';
        if (match(`${t.title} ${t.description} ${t.category} ${subjName}`)) {
          hits.push({
            type: 'task',
            id: t.id,
            kind: t.status === 'done' ? 'Concluída' : (isExamTask(t) ? 'Prova' : 'Entrega'),
            title: t.title,
            meta: `${formatDateBR(t.dueDate)}${subjName ? ` · ${subjName}` : ''}`
          });
        }
      });

      (state.schedule || []).forEach(sl => {
        if (match(`${sl.subject} ${sl.room} ${sl.teacher} ${CLASS_TYPE_LABELS[sl.classType] || ''}`)) {
          hits.push({
            type: 'schedule',
            id: sl.id,
            kind: 'Horário',
            title: sl.subject,
            meta: `${getDayLabelById(sl.day)} · ${sl.start}–${sl.end}${sl.room ? ` · ${sl.room}` : ''}`
          });
        }
      });

      Object.entries(state.subjectNotes || {}).forEach(([key, entry]) => {
        const label = key === 'geral' ? 'Anotações Gerais' : (getSubjectNameById(key) || 'Caderno');
        const linksTxt = (entry?.links || []).map(l => `${l.title} ${l.url}`).join(' ');
        if ((entry?.text || linksTxt) && match(`${label} ${entry?.text || ''} ${linksTxt}`)) {
          hits.push({
            type: 'note',
            id: key,
            kind: 'Caderno',
            title: label,
            meta: (entry?.text || '').trim().slice(0, 65) || `${(entry?.links || []).length} link(s)`
          });
        }
      });

      (state.savedVideos || []).forEach(v => {
        if (match(`${v.title} ${v.url}`)) {
          hits.push({
            type: 'video',
            id: v.id,
            kind: 'Vídeo',
            title: v.title,
            meta: v.watched ? 'Assistido' : 'Meus Vídeos'
          });
        }
      });

      (state.even3Certificates || []).forEach(c => {
        if (match(`${c.title} ${c.eventName || ''}`)) {
          hits.push({
            type: 'certificate',
            id: c.id,
            kind: 'Certificado',
            title: c.title || c.eventName || 'Certificado',
            meta: c.hours ? `${c.hours}h` : 'Horas complementares'
          });
        }
      });

      const limited = hits.slice(0, q ? 20 : 8);
      if (!limited.length) {
        box.innerHTML = `<p class="py-8 text-center text-xs text-muted">${q ? 'Nenhum resultado encontrado.' : 'Comece a digitar ou adicione matérias, entregas e anotações.'}</p>`;
        return;
      }

      box.innerHTML = limited.map(item => `
        <button type="button" onclick="jumpToGlobalSearchResult('${escapeHTML(item.type)}', '${escapeHTML(item.id)}')"
          class="w-full text-left px-3 py-2.5 hover:bg-slate-500/[0.06] transition flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-xs font-semibold truncate">${escapeHTML(item.title)}</p>
            <p class="text-[11px] text-muted truncate mt-0.5">${escapeHTML(item.meta)}</p>
          </div>
          <span class="text-[11px] text-muted shrink-0">${escapeHTML(item.kind)}</span>
        </button>`).join('');
    }

    function jumpToGlobalSearchResult(type, id) {
      closeModal('modal-global-search');
      if (type === 'subject') {
        switchTab('suap');
        openSubjectDetailModal(id);
      } else if (type === 'task') {
        openTaskModal(id);
      } else if (type === 'schedule') {
        switchTab('schedule');
        openScheduleSlotModal(id);
      } else if (type === 'note') {
        openNoteForSubjectKey(id);
      } else if (type === 'video') {
        switchTab('options');
        openToolPanel('study-ai');
      } else if (type === 'certificate') {
        switchTab('options');
        openToolPanel('certificates');
      }
    }

    let quickAddMode = 'task';

    function openQuickAddModal(mode = 'task') {
      const subjOptions = state.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`).join('');
      const taskSel = document.getElementById('qa-task-subject');
      const noteSel = document.getElementById('qa-note-subject');
      const videoSel = document.getElementById('qa-video-subject');
      if (taskSel) taskSel.innerHTML = `<option value="">Geral</option>${subjOptions}`;
      if (noteSel) noteSel.innerHTML = `<option value="geral">Anotações Gerais</option>${subjOptions}`;
      if (videoSel) videoSel.innerHTML = `<option value="geral">Geral</option>${subjOptions}`;

      const dateInp = document.getElementById('qa-task-date');
      if (dateInp && !dateInp.value) dateInp.value = toLocalISO(new Date());
      const titleInp = document.getElementById('qa-task-title');
      if (titleInp) titleInp.value = '';
      bindTaskSubjectSuggestion('qa');
      const noteText = document.getElementById('qa-note-text');
      if (noteText) noteText.value = '';
      const vidUrl = document.getElementById('qa-video-url');
      if (vidUrl) vidUrl.value = '';
      const vidTitle = document.getElementById('qa-video-title');
      if (vidTitle) vidTitle.value = '';

      setQuickAddMode(mode);
      openModal('modal-quick-add');
    }

    function setQuickAddMode(mode) {
      quickAddMode = ['task', 'note', 'video'].includes(mode) ? mode : 'task';
      document.querySelectorAll('.qa-mode-btn').forEach(btn => {
        const active = btn.dataset.qaMode === quickAddMode;
        btn.className = 'qa-mode-btn py-1.5 rounded-lg transition ' +
          (active ? 'bg-teal-600 text-white font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });
      ['task', 'note', 'video'].forEach(k => {
        const form = document.getElementById(`qa-form-${k}`);
        if (form) form.classList.toggle('hidden', k !== quickAddMode);
      });
      setTimeout(() => {
        const targetId = quickAddMode === 'task' ? 'qa-task-title' : (quickAddMode === 'note' ? 'qa-note-text' : 'qa-video-url');
        document.getElementById(targetId)?.focus();
      }, 30);
    }

    function submitQuickAddTask(ev) {
      ev.preventDefault();
      const title = document.getElementById('qa-task-title')?.value.trim();
      const dueDate = document.getElementById('qa-task-date')?.value || toLocalISO(new Date());
      const category = document.getElementById('qa-task-category')?.value || 'Prova Presencial';
      const subjectId = document.getElementById('qa-task-subject')?.value || '';
      if (!title) return;
      state.tasks.push({
        id: uid(),
        uidIcs: '',
        title: title.slice(0, 140),
        source: category === 'Moodle' ? 'moodle' : 'extra',
        category,
        subjectId,
        dueDate,
        priority: category === 'Prova Presencial' ? 'alta' : 'media',
        status: 'todo',
        description: '',
        subtasks: []
      });
      saveState();
      closeModal('modal-quick-add');
      renderAll();
      showToast('Entrega adicionada!', 'success');
    }

    function submitQuickAddNote(ev) {
      ev.preventDefault();
      const key = document.getElementById('qa-note-subject')?.value || 'geral';
      const text = document.getElementById('qa-note-text')?.value.trim();
      if (!text) return;
      state.subjectNotes = state.subjectNotes || {};
      const cur = state.subjectNotes[key] || { text: '', links: [], updatedAt: '' };
      cur.text = cur.text ? `${cur.text.trim()}\n\n${text}` : text;
      cur.text = cur.text.slice(0, 12000);
      cur.updatedAt = new Date().toISOString();
      state.subjectNotes[key] = cur;
      selectedNoteSubjectKey = key;
      saveState();
      closeModal('modal-quick-add');
      renderAll();
      showToast('Anotação salva no Caderno!', 'success');
    }

    function submitQuickAddVideo(ev) {
      ev.preventDefault();
      const url = document.getElementById('qa-video-url')?.value.trim() || '';
      const title = document.getElementById('qa-video-title')?.value.trim() || '';
      const subjectKey = document.getElementById('qa-video-subject')?.value || 'geral';
      if (saveVideoLinkItem(title, url, subjectKey)) {
        closeModal('modal-quick-add');
        renderAll();
      }
    }

    function computeWeightedIra(subjects = state.subjects) {
      const list = Array.isArray(subjects) ? subjects : [];
      if (!list.length) return { value: 0, simpleAvg: 0, totalCh: 0, isWeighted: false };
      let sumSimple = 0;
      let sumWeighted = 0;
      let sumCh = 0;
      for (const s of list) {
        const tot = getSubjectTotal(s);
        sumSimple += tot;
        const ch = Number(s?.meta?.cargaHoraria) || 0;
        if (ch > 0) {
          sumWeighted += tot * ch;
          sumCh += ch;
        }
      }
      const simpleAvg = Math.round((sumSimple / list.length) * 100) / 100;
      const isWeighted = sumCh > 0;
      const value = isWeighted ? Math.round((sumWeighted / sumCh) * 100) / 100 : simpleAvg;
      return { value, simpleAvg, totalCh: Math.round(sumCh), isWeighted };
    }

    function evaluateSubjectAcademicStanding(subj, stagesCount = (state.config.stages === 4 ? 4 : 3), metaPts = state.config.meta) {
      const total = getSubjectTotal(subj);
      const missing = Math.max(0, Math.round((metaPts - total) * 100) / 100);
      const surplus = Math.max(0, Math.round((total - metaPts) * 100) / 100);
      const absInfo = computeSubjectAbsenceMargin(subj);
      const limitPct = Math.max(1, Number(state.config.absenceLimit) || 25);
      const minFreqPct = 100 - limitPct;
      const rawFreq = (subj?.meta?.freqPct !== null && subj?.meta?.freqPct !== undefined) ? Number(subj.meta.freqPct) : null;
      const freqExceeded = absInfo.exceeded || (rawFreq !== null && Number.isFinite(rawFreq) && rawFreq < minFreqPct - 0.01);

      const openIdxs = [];
      for (let i = 0; i < stagesCount; i++) {
        const ev = evaluateTrimester(subj?.stages?.[i]);
        if (ev.effective <= 0 && !ev.didRec) openIdxs.push(i);
      }
      const allStagesGraded = stagesCount > 0 && openIdxs.length === 0;
      const smallScale = metaPts <= 10;
      const examFloor = smallScale ? 3 : 30;
      const recFinalTarget = metaPts;

      if (freqExceeded) {
        return {
          approved: false,
          gradeReached: total >= metaPts,
          status: 'risk_absence',
          total,
          missing,
          surplus,
          nafNeeded: null,
          badgeText: total >= metaPts ? 'Nota OK · Risco Faltas' : 'Risco por Faltas',
          detailText: total >= metaPts
            ? `Nota atingiu ${formatCompactBR(metaPts)} pts, mas faltas ultrapassaram ${formatCompactBR(limitPct)}%`
            : `Faltas acima do limite de ${formatCompactBR(limitPct)}% e faltam ${formatNumBR(missing)} pts`,
          toneClass: 'text-rose-500',
          barClass: 'bg-rose-500'
        };
      }

      if (total >= metaPts) {
        return {
          approved: true,
          gradeReached: true,
          status: 'approved',
          total,
          missing: 0,
          surplus,
          nafNeeded: null,
          badgeText: `Aprovado${surplus > 0 ? ` +${formatNumBR(surplus)}` : ''}`,
          detailText: absInfo.critical
            ? `Na meta · atenção: margem de apenas ${absInfo.remaining} aula(s)`
            : `Aprovado por nota e frequência (+${formatNumBR(surplus)})`,
          toneClass: 'text-emerald-500',
          barClass: 'bg-emerald-500'
        };
      }

      if (allStagesGraded && total >= examFloor) {
        return {
          approved: false,
          gradeReached: false,
          status: 'final_exam',
          total,
          missing,
          surplus: 0,
          nafNeeded: recFinalTarget,
          badgeText: `Rec Final (≥ ${formatCompactBR(recFinalTarget)})`,
          detailText: `Direito à Rec Final (≥ ${formatCompactBR(examFloor)} pts) · precisa tirar ≥ ${formatCompactBR(recFinalTarget)} pts`,
          toneClass: 'text-amber-500',
          barClass: 'bg-amber-500'
        };
      }

      if (allStagesGraded && total < examFloor) {
        return {
          approved: false,
          gradeReached: false,
          status: 'below_min',
          total,
          missing,
          surplus: 0,
          nafNeeded: null,
          badgeText: `Abaixo de ${formatCompactBR(examFloor)} · Sem Rec Final`,
          detailText: `Soma fechada abaixo de ${formatCompactBR(examFloor)} pts (mínimo para Rec Final é ${formatCompactBR(examFloor)})`,
          toneClass: 'text-rose-500',
          barClass: 'bg-rose-500'
        };
      }

      const toneClass = missing <= (smallScale ? 1 : 10)
        ? 'text-teal-500'
        : (missing <= (smallScale ? 2.5 : 25) ? 'text-amber-500' : 'text-rose-500');
      return {
        approved: false,
        gradeReached: false,
        status: 'in_progress',
        total,
        missing,
        surplus: 0,
        nafNeeded: null,
        badgeText: `Faltam ${formatNumBR(missing)}`,
        detailText: `Faltam ${formatNumBR(missing)} p/ ${formatCompactBR(metaPts)}`,
        toneClass,
        barClass: 'bg-teal-500'
      };
    }

    function renderOverviewTab() {
      const meta = state.config.meta;
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const totalSubj = state.subjects.length;
      const standings = state.subjects.map(s => ({ subj: s, standing: evaluateSubjectAcademicStanding(s, stagesCount, meta) }));
      const approvedCount = standings.filter(x => x.standing.approved).length;
      const iraStats = computeWeightedIra(state.subjects);
      const avgPts = iraStats.value;
      const approvalRatio = totalSubj ? Math.round((approvedCount / totalSubj) * 100) : 0;

      const pendingTasks = state.tasks
        .filter(isTaskPendingActive)
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      const overdueCount = pendingTasks.filter(t => daysUntil(t.dueDate) < 0).length;
      const nextTask = pendingTasks[0] || null;
      const abs = getAbsenceMeta();

      // Anel SVG da Frequência
      const radius = 22;
      const circum = 2 * Math.PI * radius;
      const dashOffset = circum - (Math.min(100, abs.barPct) / 100) * circum;

      document.getElementById('overview-cards').innerHTML = `
        <!-- Métrica 1: Aprovação -->
        <button type="button" onclick="switchTab('suap')" class="text-left p-5 sm:p-6 bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] transition space-y-1.5">
          <p class="text-[11px] font-medium text-muted">Aprovação</p>
          <p class="privacy-blur text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums leading-none">${approvedCount}<span class="text-sm font-normal text-muted">/${totalSubj}</span></p>
          <p class="text-[11px] text-muted truncate">${iraStats.isWeighted ? 'IRA' : 'Média'} <span class="privacy-blur font-medium text-[var(--text-main)]">${formatNumBR(avgPts)}</span> · meta ${formatCompactBR(meta)}</p>
        </button>

        <!-- Métrica 2: Faltas -->
        <div class="p-5 sm:p-6 bg-[var(--bg-card)] space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[11px] font-medium text-muted">Faltas</p>
            ${editingDashAbsence ? '' : `<button type="button" onclick="toggleDashAbsenceEdit(true)" class="text-[11px] font-medium text-muted hover:text-teal-500 transition">Editar</button>`}
          </div>
          ${editingDashAbsence ? `
            <form onsubmit="saveDashAbsenceEdit(event)" class="flex items-center gap-1.5">
              <input id="dash-abs-input" type="text" inputmode="decimal" value="${formatCompactBR(abs.pct)}"
                class="w-16 px-2 py-1 rounded-lg text-xs font-semibold surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
              <button type="submit" class="px-2 py-1 rounded-lg text-[11px] font-semibold bg-teal-600 text-white">OK</button>
              <button type="button" onclick="toggleDashAbsenceEdit(false)" class="px-1.5 py-1 rounded-lg text-[11px] text-muted">✕</button>
            </form>
          ` : `
            <p class="privacy-blur text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums leading-none ${abs.pct >= 20 ? 'text-rose-500' : ''}">${formatCompactBR(abs.pct)}%<span class="text-sm font-normal text-muted"> /${formatCompactBR(abs.limit)}%</span></p>
          `}
          <p class="text-[11px] text-muted truncate">
            ${abs.remaining >= 0 ? `Margem de <span class="privacy-blur font-medium text-[var(--text-main)]">${formatCompactBR(abs.remaining)}%</span>` : `<span class="text-rose-500 font-medium">Limite excedido</span>`}
          </p>
        </div>

        <!-- Métrica 3: Pendências -->
        <button type="button" onclick="switchTab('moodle')" class="text-left p-5 sm:p-6 bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] transition space-y-1.5">
          <p class="text-[11px] font-medium text-muted">Pendências</p>
          <p class="text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums leading-none">${pendingTasks.length}</p>
          <p class="text-[11px] truncate ${overdueCount > 0 ? 'text-rose-500 font-medium' : 'text-muted'}">
            ${overdueCount > 0 ? `${overdueCount} atrasada(s)` : 'Em dia'}
          </p>
        </button>

        <!-- Métrica 4: Próximo Prazo -->
        <div class="p-5 sm:p-6 bg-[var(--bg-card)] space-y-1.5">
          <p class="text-[11px] font-medium text-muted">Próximo prazo</p>
          <p class="text-[15px] font-semibold truncate pt-0.5 ${nextTask && daysUntil(nextTask.dueDate) <= 1 ? 'text-rose-500' : ''}"
            title="${nextTask ? escapeHTML(nextTask.title) : ''}">
            ${nextTask ? escapeHTML(nextTask.title) : 'Tudo em dia'}
          </p>
          <p class="text-[11px] text-muted truncate">
            ${nextTask ? `${formatDateBR(nextTask.dueDate)} · ${escapeHTML(formatDueLabel(nextTask.dueDate))}` : 'Sem entregas pendentes'}
          </p>
        </div>
      `;

      renderOverviewExamDayBanner(pendingTasks);
      renderOverviewSyncDiffBanner();
      renderOverviewScheduleStrip();
      renderOverviewTodayPanel();
      renderOverviewStudyFirst(pendingTasks);

      // Radar de Prioridade
      const radarItems = [];
      if (abs.pct >= 15) {
        radarItems.push({
          type: 'absence',
          urgent: abs.pct >= 20,
          title: `Frequência em ${formatCompactBR(abs.presencePct)}%`,
          detail: `Margem restante de ${formatCompactBR(Math.max(0, abs.remaining))}% até o limite de ${formatCompactBR(abs.limit)}%.`,
          badge: abs.statusLabel
        });
      }

      const attentionSubjects = standings
        .filter(x => !x.standing.approved)
        .sort((a, b) => {
          const aRisk = a.standing.status === 'risk_absence' ? 1000 : a.standing.missing;
          const bRisk = b.standing.status === 'risk_absence' ? 1000 : b.standing.missing;
          return bRisk - aRisk;
        });

      attentionSubjects.forEach(({ subj, standing }) => {
        const linked = pendingTasks.filter(t => t.subjectId === subj.id);
        const absSubj = computeSubjectAbsenceMargin(subj);
        const detailText = standing.status === 'risk_absence'
          ? `${formatNumBR(standing.total)} pts · ${absSubj.hasTotal ? `${absSubj.curFaltas}/${absSubj.maxFaltas} faltas` : 'frequência abaixo do mínimo'}`
          : (standing.status === 'final_exam'
            ? `${formatNumBR(standing.total)} pts fechados · Rec Final (precisa ≥ ${formatCompactBR(standing.nafNeeded)} pts)`
            : `${formatNumBR(standing.total)} pts acumulados${linked.length ? ` · ${linked.length} entrega(s)` : ''}`);
        radarItems.push({
          type: 'subject',
          subjectId: subj.id,
          urgent: standing.status === 'risk_absence' || standing.status === 'below_min' || standing.missing >= 25 || linked.some(t => daysUntil(t.dueDate) <= 2),
          title: subj.name,
          detail: detailText,
          badge: standing.badgeText
        });
      });

      const radarCountEl = document.getElementById('radar-count-badge');
      if (radarCountEl) radarCountEl.textContent = radarItems.length ? `${radarItems.length}` : '';

      document.getElementById('priority-radar-list').innerHTML = radarItems.length
        ? radarItems.map(item => `
            <div class="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="text-xs font-semibold truncate">${escapeHTML(item.title)}</p>
                <p class="privacy-blur text-[11px] text-muted truncate mt-0.5">${escapeHTML(item.detail)}</p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="privacy-blur text-[11px] font-mono font-semibold tabular-nums ${item.urgent ? 'text-rose-500' : 'text-amber-500'}">
                  ${escapeHTML(item.badge)}
                </span>
                ${item.type === 'subject' ? `
                  <button type="button" onclick="openStudyForSubject('${escapeHTML(item.subjectId)}')"
                    class="text-[11px] font-semibold text-teal-500 hover:underline">
                    Estudar
                  </button>
                  <button type="button" onclick="openSubjectDetailModal('${escapeHTML(item.subjectId)}')"
                    class="text-[11px] font-medium text-muted hover:text-[var(--text-main)]">
                    Notas
                  </button>
                ` : ''}
              </div>
            </div>
          `).join('')
        : (state.subjects.length === 0
          ? `<div class="py-8 text-center space-y-3">
              <p class="text-xs text-muted">Conecte seu SUAP ou importe o PDF do boletim para acompanhar suas notas.</p>
              <button type="button" onclick="openConnectModal()" class="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">
                Conectar SUAP e AVA
              </button>
            </div>`
          : `<p class="py-8 text-center text-xs text-muted">Todas as disciplinas estão na meta.</p>`);

      // Filtros da Linha do Tempo
      document.querySelectorAll('.ovf-btn').forEach(btn => {
        const active = btn.dataset.ovf === state.overviewFilter;
        btn.className = 'ovf-btn px-2.5 py-1 rounded-lg text-xs transition ' +
          (active ? 'bg-[var(--bg-hover)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });

      let timeline = pendingTasks.slice();
      if (state.overviewFilter === 'urgent') timeline = timeline.filter(t => daysUntil(t.dueDate) <= 3);
      if (state.overviewFilter === 'moodle') timeline = timeline.filter(t => t.source === 'moodle');
      if (state.overviewFilter === 'extra') timeline = timeline.filter(t => t.source === 'extra');

      const timelineEl = document.getElementById('overview-timeline');
      timelineEl.innerHTML = timeline.length
        ? timeline.map(t => {
            const diff = daysUntil(t.dueDate);
            const subjName = getSubjectNameById(t.subjectId);
            const metaLine = [subjName, t.source === 'moodle' ? 'AVA' : t.category, formatDateBR(t.dueDate)].filter(Boolean).join(' · ');
            return `
              <div data-swipe-task-id="${escapeHTML(t.id)}" class="swipe-task-row py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div class="flex items-start gap-2.5 min-w-0">
                  <input type="checkbox" onchange="toggleTaskDoneQuick('${escapeHTML(t.id)}')"
                    class="mt-0.5 w-4 h-4 accent-teal-600 rounded cursor-pointer shrink-0" />
                  <div class="min-w-0">
                    <p class="text-xs font-semibold truncate">${escapeHTML(t.title)}</p>
                    <p class="text-[11px] text-muted truncate mt-0.5">${escapeHTML(metaLine)}</p>
                  </div>
                </div>
                <span class="text-[11px] font-mono font-semibold shrink-0 tabular-nums ${diff < 0 ? 'text-rose-500' : diff <= 2 ? 'text-amber-500' : 'text-muted'}">
                  ${escapeHTML(formatDueLabel(t.dueDate))}
                </span>
              </div>
            `;
          }).join('')
        : `<p class="py-8 text-center text-xs text-muted">Nenhuma entrega pendente.</p>`;
      attachSwipeToComplete(timelineEl);
    }

    /* =========================================================================
       6. ABA 2: BOLETIM TRIMESTRAL INTERATIVO & SIMULADOR DE METAS
       ========================================================================= */
    function setSuapFilter(filter) {
      state.suapFilter = filter;
      saveState();
      renderSuapTab();
    }

    function toggleSuapAbsenceEdit(open) {
      editingSuapAbsence = open;
      renderSuapTab();
      if (open) setTimeout(() => document.getElementById('suap-abs-input')?.focus(), 30);
    }

    function saveSuapAbsenceEdit(ev) {
      ev.preventDefault();
      const val = parseNumOrNull(document.getElementById('suap-abs-input')?.value);
      if (val === null || val > 100) {
        showToast('Informe um percentual válido entre 0 e 100.', 'warn');
        return;
      }
      state.absencePct = val;
      editingSuapAbsence = false;
      saveState();
      renderAll();
      showToast(`% de Faltas Geral atualizada para ${formatCompactBR(val)}%!`, 'success');
    }

    function computeSubjectAbsenceMargin(subj) {
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const limitPct = Math.max(1, Number(state.config.absenceLimit) || 25);
      const m = (subj && subj.meta) || {};
      const stageList = Array.isArray(subj?.stages) ? subj.stages.slice(0, stagesCount) : [];
      const hasStageFaltas = stageList.some(st => st?.faltas !== null && st?.faltas !== undefined);
      const sumStageFaltas = stageList.reduce((acc, st) => acc + (Number(st?.faltas) || 0), 0);
      const curFaltas = (m.faltasTotal !== null && m.faltasTotal !== undefined)
        ? Math.max(0, Math.round(Number(m.faltasTotal) || 0))
        : (hasStageFaltas ? Math.max(0, Math.round(sumStageFaltas)) : null);

      let totalAulas = 0;
      const ch = Number(m.cargaHoraria) || 0;
      const ad = Number(m.aulasDadas) || 0;
      const fp = (m.freqPct !== null && m.freqPct !== undefined) ? Number(m.freqPct) : null;
      if (curFaltas && curFaltas > 0 && fp !== null && fp > 0 && fp < 99.95) {
        const implied = Math.round(curFaltas / ((100 - fp) / 100));
        if (implied >= Math.max(15, ad) && implied <= 420) {
          totalAulas = implied;
        }
      }
      if (!totalAulas && ch > 0) {
        totalAulas = Math.max(Math.round(ch), Math.round(ad));
      } else if (!totalAulas && ad > 0) {
        totalAulas = Math.round(ad);
      }

      if (!totalAulas) {
        return {
          hasTotal: false,
          totalAulas: null,
          curFaltas,
          maxFaltas: null,
          remaining: null,
          exceeded: false,
          critical: false
        };
      }

      const maxFaltas = Math.floor((totalAulas * limitPct) / 100 + 1e-6);
      const used = curFaltas !== null ? curFaltas : 0;
      const remaining = maxFaltas - used;
      return {
        hasTotal: true,
        totalAulas,
        curFaltas: used,
        maxFaltas,
        remaining,
        exceeded: remaining < 0,
        critical: remaining >= 0 && remaining <= 2
      };
    }

    function adjustSubjectFaltasQuick(subjectId, delta) {
      const subj = state.subjects.find(s => s.id === subjectId);
      if (!subj) return;
      if (!subj.meta) subj.meta = {};
      const info = computeSubjectAbsenceMargin(subj);
      const base = info.curFaltas !== null ? info.curFaltas : 0;
      const next = Math.max(0, base + Number(delta || 0));
      subj.meta.faltasTotal = next;
      if (info.hasTotal && info.totalAulas > 0) {
        subj.meta.freqPct = round2(Math.max(0, Math.min(100, ((info.totalAulas - next) / info.totalAulas) * 100)));
      }
      hapticTap(8);
      saveState();
      renderAll();
      if (currentDetailSubjectId === subjectId) {
        renderSubjectDetailModal();
      }
    }

    function computeSubjectStageNeedSummary(subj, stagesCount = 3, metaPts = 60) {
      const total = getSubjectTotal(subj);
      if (total >= metaPts) return null;
      const missing = round2(Math.max(0, metaPts - total));
      const periodShort = stagesCount === 3 ? 'Trim' : 'Bim';
      const openIdxs = [];
      for (let i = 0; i < stagesCount; i++) {
        const ev = evaluateTrimester(subj?.stages?.[i]);
        if (ev.effective <= 0 && !ev.didRec) openIdxs.push(i);
      }

      if (openIdxs.length === 1) {
        const idx = openIdxs[0];
        const ceiling = analyzeStageDistribution(subj?.stages?.[idx], idx, stagesCount, metaPts).stageCeiling;
        if (ceiling > 0 && missing <= ceiling) {
          const pct = Math.round((missing / ceiling) * 100);
          return {
            shortLabel: `Precisa ${formatNumBR(missing)}/${formatCompactBR(ceiling)} no ${idx + 1}º ${periodShort}`,
            label: `Precisa de ${formatNumBR(missing)} / ${formatCompactBR(ceiling)} pts no ${idx + 1}º ${periodShort} (${pct}%)`,
            needsRec: false
          };
        }
        return {
          shortLabel: `Exige Rec no ${idx + 1}º ${periodShort} ou anterior`,
          label: `Faltam ${formatNumBR(missing)} pts (acima dos ${formatCompactBR(ceiling)} pts do ${idx + 1}º ${periodShort} · exige Rec)`,
          needsRec: true
        };
      }

      if (openIdxs.length >= 2) {
        const sumCeil = round2(openIdxs.reduce((acc, idx) => acc + analyzeStageDistribution(subj?.stages?.[idx], idx, stagesCount, metaPts).stageCeiling, 0));
        const perStage = round2(missing / openIdxs.length);
        if (sumCeil <= 0 || missing <= sumCeil) {
          return {
            shortLabel: `~${formatNumBR(perStage)} pts/etapa (${openIdxs.length} abertas)`,
            label: `Média necessária: ~${formatNumBR(perStage)} pts nas ${openIdxs.length} etapas abertas`,
            needsRec: false
          };
        }
        return {
          shortLabel: `Exige Rec (${formatNumBR(missing)} pts restantes)`,
          label: `Faltam ${formatNumBR(missing)} pts (exige Recuperação)`,
          needsRec: true
        };
      }

      const smallScale = metaPts <= 10;
      const examFloor = smallScale ? 3 : 30;
      if (total >= examFloor) {
        return {
          shortLabel: `Rec Final · precisa ≥ ${formatCompactBR(metaPts)} pts`,
          label: `Etapas lançadas (${formatNumBR(total)} pts · entre ${formatCompactBR(examFloor)} e <${formatCompactBR(metaPts)}) · direito à Rec Final (precisa ≥ ${formatCompactBR(metaPts)} pts)`,
          needsRec: true
        };
      }
      return {
        shortLabel: `Abaixo de ${formatCompactBR(examFloor)} pts · sem Rec Final`,
        label: `Etapas lançadas abaixo de ${formatCompactBR(examFloor)} pts (mínimo p/ Rec Final é ${formatCompactBR(examFloor)} pts)`,
        needsRec: true
      };
    }

    function renderSuapTab() {
      const abs = getAbsenceMeta();
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const meta = state.config.meta;
      const maxScale = meta <= 10 ? 10 : 100;

      document.getElementById('suap-absence-bar').innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div class="flex items-center gap-2 text-xs">
            <span class="font-semibold">Frequência <span class="privacy-blur tabular-nums">${formatCompactBR(abs.presencePct)}%</span></span>
            <span class="text-muted">·</span>
            <span class="privacy-blur text-muted">${abs.statusLabel}</span>
          </div>
          ${editingSuapAbsence ? `
            <form onsubmit="saveSuapAbsenceEdit(event)" class="flex items-center gap-1.5">
              <input id="suap-abs-input" type="text" inputmode="decimal" value="${formatCompactBR(abs.pct)}"
                class="w-16 px-2 py-1 rounded-lg text-xs font-bold surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
              <span class="text-xs text-muted">%</span>
              <button type="submit" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-600 text-white">OK</button>
              <button type="button" onclick="toggleSuapAbsenceEdit(false)" class="px-1.5 py-1 rounded-lg text-[11px] text-muted">✕</button>
            </form>
          ` : `
            <button type="button" onclick="toggleSuapAbsenceEdit(true)" class="text-xs font-medium text-muted hover:text-teal-500 transition tabular-nums">
              Faltas: <span class="privacy-blur font-semibold ${abs.textClass}">${formatCompactBR(abs.pct)}%</span> / ${formatCompactBR(abs.limit)}% · Editar
            </button>
          `}
        </div>
        <div class="w-full h-1.5 rounded-full bg-slate-500/15 overflow-hidden">
          <div class="h-full rounded-full ${abs.barClass} transition-all" style="width:${abs.barPct}%"></div>
        </div>
      `;

      document.querySelectorAll('.spf-btn').forEach(btn => {
        const active = btn.dataset.spf === state.suapFilter;
        btn.className = 'spf-btn px-2.5 py-1 rounded-lg text-xs whitespace-nowrap transition ' +
          (active ? 'bg-[var(--bg-hover)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });

      const impBadge = document.getElementById('suap-last-import-badge');
      if (impBadge) {
        if (state.lastImport) {
          const d = new Date(state.lastImport.at);
          const when = isNaN(d) ? '' : ` · ${d.toLocaleDateString('pt-BR')}`;
          impBadge.textContent = `Sincronizado${when}`;
          impBadge.classList.remove('hidden');
        } else {
          impBadge.classList.add('hidden');
        }
      }

      document.getElementById('suap-meta-pill').textContent =
        `Meta ${formatCompactBR(meta)} · ${stagesCount === 3 ? '3 trimestres' : '4 bimestres'}`;

      document.getElementById('suap-table-head').innerHTML = `
        <tr class="text-[11px] font-medium text-muted border-b" style="border-color: var(--border-subtle);">
          <th class="py-3 px-5 font-medium">Disciplina</th>
          ${Array.from({ length: stagesCount }, (_, i) => `<th class="py-3 px-3 text-center font-medium">${getPeriodName(i, stagesCount)}</th>`).join('')}
          <th class="py-3 px-4 font-medium min-w-[180px]">Acumulado</th>
          <th class="py-3 px-5 text-right font-medium">Ações</th>
        </tr>
      `;

      const search = normalizeText(document.getElementById('suap-search')?.value || '');
      const sortBy = document.getElementById('suap-sort')?.value || 'name';

      const allWithDist = state.subjects.map(subj => {
        const total = getSubjectTotal(subj);
        const missing = Math.round((meta - total) * 10) / 10;
        const dist = analyzeSubjectDistribution(subj, stagesCount, meta);
        const standing = evaluateSubjectAcademicStanding(subj, stagesCount, meta);
        return { subj, total, missing, dist, standing };
      });

      let list = allWithDist.slice();

      if (search) list = list.filter(x => normalizeText(x.subj.name).includes(search));
      if (state.suapFilter === 'approved') list = list.filter(x => x.standing.approved);
      if (state.suapFilter === 'close') list = list.filter(x => !x.standing.approved && x.standing.status !== 'risk_absence' && x.missing > 0 && x.missing <= 15);
      if (state.suapFilter === 'need') list = list.filter(x => x.standing.status === 'risk_absence' || x.standing.status === 'final_exam' || x.standing.status === 'below_min' || x.missing > 15);

      if (sortBy === 'lowest') list.sort((a, b) => a.total - b.total);
      else if (sortBy === 'highest') list.sort((a, b) => b.total - a.total);
      else list.sort((a, b) => a.subj.name.localeCompare(b.subj.name, 'pt-BR'));

      const mobileListEl = document.getElementById('suap-mobile-list');
      if (!list.length) {
        const emptyHtml = `
          <div class="py-10 px-4 text-center text-xs text-muted">
            ${state.subjects.length === 0 ? 'Nenhuma disciplina cadastrada ainda. Use Conectar SUAP ou Importar PDF acima.' : 'Nenhuma disciplina encontrada para este filtro.'}
          </div>
        `;
        if (mobileListEl) mobileListEl.innerHTML = emptyHtml;
        document.getElementById('suap-table-body').innerHTML = `<tr><td colspan="${stagesCount + 3}">${emptyHtml}</td></tr>`;
        return;
      }

      if (mobileListEl) {
        mobileListEl.innerHTML = list.map(({ subj, total, missing, dist, standing }) => {
          const approved = standing.approved;
          const pctBar = Math.min(100, (total / maxScale) * 100);
          const metaPos = Math.min(100, (meta / maxScale) * 100);
          const isExpanded = expandedSuapSubjects.has(subj.id);
          const statusText = `<span class="privacy-blur text-[11px] font-medium ${standing.toneClass}">${escapeHTML(standing.badgeText)}</span>`;

          const absInfoMob = computeSubjectAbsenceMargin(subj);
          const stageNeedMob = computeSubjectStageNeedSummary(subj, stagesCount, meta);
          const mobInsights = [];
          if (absInfoMob.hasTotal) {
            mobInsights.push(
              absInfoMob.exceeded
                ? `<span class="text-rose-500 font-medium">Faltas acima do limite (${absInfoMob.curFaltas}/${absInfoMob.maxFaltas})</span>`
                : `<span class="${absInfoMob.critical ? 'text-amber-500 font-medium' : ''}">Margem: ${absInfoMob.remaining} aula(s)</span>`
            );
          } else if (absInfoMob.curFaltas !== null) {
            mobInsights.push(`<span>${absInfoMob.curFaltas} falta(s)</span>`);
          }
          if (stageNeedMob) {
            mobInsights.push(`<span class="${stageNeedMob.needsRec ? 'text-amber-500 font-medium' : ''}">${escapeHTML(stageNeedMob.shortLabel)}</span>`);
          }

          const mobStages = Array.from({ length: stagesCount }, (_, i) => {
            const ev = evaluateTrimester(subj.stages[i]);
            return `
              <button type="button" onclick="openSubjectModal('${escapeHTML(subj.id)}', ${i})"
                class="flex flex-col items-center justify-center py-1.5 px-1 rounded-lg hover:bg-[var(--bg-hover)] transition">
                <span class="text-[10px] text-muted">${i + 1}º ${stagesCount === 3 ? 'Trim' : 'Bim'}</span>
                <span class="privacy-blur text-xs font-semibold tabular-nums mt-0.5">${formatNumBR(ev.effective)}${ev.usedRec ? ' <span class="text-[9px] text-emerald-500">↑</span>' : ''}</span>
              </button>
            `;
          }).join('');

          return `
            <div class="p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <button type="button" onclick="toggleSuapSubjectExpand('${escapeHTML(subj.id)}')" aria-expanded="${isExpanded}" data-copy-text="${escapeHTML(subj.name)}"
                  class="text-left text-xs font-semibold leading-snug min-w-0 flex-1 inline-flex items-start gap-1.5 hover:text-teal-500 transition">
                  <span class="text-muted text-[11px] mt-0.5 shrink-0 transition-transform ${isExpanded ? 'rotate-180 text-teal-500' : ''}">▾</span>
                  <span class="min-w-0">${escapeHTML(subj.name)}</span>
                </button>
                <div class="flex items-baseline gap-2 shrink-0">
                  <span class="privacy-blur text-sm font-bold tabular-nums ${approved ? 'text-emerald-500' : ''}">${formatNumBR(total)}</span>
                  ${statusText}
                </div>
              </div>
              <div class="relative w-full h-1 rounded-full bg-slate-500/15 overflow-visible">
                <div class="h-full rounded-full ${standing.barClass} transition-all" style="width:${pctBar}%"></div>
                <div class="absolute top-[-2px] w-px h-2 bg-rose-500/80" style="left:${metaPos}%"></div>
              </div>
              ${mobInsights.length ? `<p class="privacy-blur text-[11px] text-muted tabular-nums leading-snug">${mobInsights.join(' · ')}</p>` : ''}
              <div class="flex items-center justify-between gap-2 pt-0.5">
                <div class="grid ${stagesCount === 4 ? 'grid-cols-4' : 'grid-cols-3'} gap-1 flex-1">
                  ${mobStages}
                </div>
                <button type="button" onclick="toggleSuapSubjectExpand('${escapeHTML(subj.id)}')" aria-expanded="${isExpanded}" title="Ver avaliações da matéria"
                  class="px-2 py-1.5 rounded-lg text-[11px] font-medium ${isExpanded ? 'bg-teal-500/15 text-teal-500' : 'text-teal-500 hover:bg-teal-500/10'} transition shrink-0 whitespace-nowrap">
                  ${isExpanded ? 'Ocultar' : (dist.count ? `${dist.count} aval.` : 'Notas')}
                </button>
                <button type="button" onclick="openSubjectDetailModal('${escapeHTML(subj.id)}')" title="Abrir detalhamento completo"
                  class="px-2 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] transition shrink-0">Detalhar</button>
                <button type="button" onclick="deleteSubject('${escapeHTML(subj.id)}')" title="Remover disciplina"
                  class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-xs text-muted hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0">✕</button>
              </div>
              ${isExpanded ? `<div class="pt-1">${renderInlineSubjectGradesPanel(subj, stagesCount, meta)}</div>` : ''}
            </div>
          `;
        }).join('');
      }

      document.getElementById('suap-table-body').innerHTML = list.map(({ subj, total, missing, dist, standing }) => {
        const approved = standing.approved;
        const pctBar = Math.min(100, (total / maxScale) * 100);
        const metaPos = Math.min(100, (meta / maxScale) * 100);
        const isExpanded = expandedSuapSubjects.has(subj.id);

        const cells = Array.from({ length: stagesCount }, (_, i) => {
          const ev = evaluateTrimester(subj.stages[i]);
          const fStage = subj.stages[i]?.faltas;
          return `
            <td class="py-3.5 px-2 text-center">
              <button type="button" onclick="openSubjectModal('${escapeHTML(subj.id)}', ${i})" title="${escapeHTML(ev.tooltip)}"
                class="inline-flex flex-col items-center justify-center min-w-[60px] px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition">
                <div class="privacy-blur flex items-center gap-1 text-[13px] font-semibold tabular-nums">
                  <span>${formatNumBR(ev.effective)}</span>
                  ${ev.usedRec ? '<span class="text-[10px] font-medium text-emerald-500">↑</span>' : ''}
                </div>
                <span class="privacy-blur text-[10px] text-muted tabular-nums">
                  ${ev.usedRec
                    ? `Trim ${formatNumBR(ev.nota)}`
                    : (ev.didRec ? `Rec ${formatNumBR(ev.rec)}` : (fStage !== null && fStage !== undefined ? `${formatCompactBR(fStage)} f.` : '—'))}
                </span>
              </button>
            </td>
          `;
        }).join('');

        const statusText = `<span class="privacy-blur text-[11px] font-medium ${standing.toneClass} tabular-nums">${escapeHTML(standing.badgeText)}</span>`;

        const absInfoDesk = computeSubjectAbsenceMargin(subj);
        const stageNeedDesk = computeSubjectStageNeedSummary(subj, stagesCount, meta);
        const metaSubParts = [];
        if (subj.meta?.freqPct !== null && subj.meta?.freqPct !== undefined) {
          metaSubParts.push(`Freq. ${formatCompactBR(subj.meta.freqPct)}%`);
        }
        if (absInfoDesk.curFaltas !== null && absInfoDesk.curFaltas !== undefined) {
          metaSubParts.push(`${formatCompactBR(absInfoDesk.curFaltas)} falta(s)`);
        }
        if (absInfoDesk.hasTotal) {
          metaSubParts.push(
            absInfoDesk.exceeded
              ? `<span class="text-rose-500 font-semibold">Limite excedido (${absInfoDesk.curFaltas}/${absInfoDesk.maxFaltas})</span>`
              : `<span class="${absInfoDesk.critical ? 'text-amber-500 font-semibold' : ''}">Margem: ${absInfoDesk.remaining} aula(s)</span>`
          );
        }
        if (dist.count > 0) {
          metaSubParts.push(`${dist.count} ${dist.count === 1 ? 'avaliação' : 'avaliações'}`);
        }

        return `
          <tr class="hover:bg-[var(--bg-hover)] transition ${isExpanded ? 'bg-[var(--bg-hover)]/60' : ''}">
            <td class="py-3.5 px-5 text-xs sm:text-[13px] font-medium">
              <button type="button" onclick="toggleSuapSubjectExpand('${escapeHTML(subj.id)}')" aria-expanded="${isExpanded}"
                class="text-left font-semibold hover:text-teal-500 transition inline-flex items-center gap-2">
                <span class="text-muted text-[11px] transition-transform inline-block ${isExpanded ? 'rotate-180 text-teal-500' : ''}">▾</span>
                <span>${escapeHTML(subj.name)}</span>
              </button>
              ${metaSubParts.length ? `
                <span class="privacy-blur block text-[11px] text-muted mt-0.5 pl-4 tabular-nums">
                  ${metaSubParts.join(' · ')}
                </span>
              ` : ''}
            </td>
            ${cells}
            <td class="py-3.5 px-4">
              <div class="flex items-baseline justify-between gap-2 mb-1.5">
                <span class="privacy-blur text-sm font-semibold tabular-nums ${approved ? 'text-emerald-500' : (standing.status === 'risk_absence' ? 'text-rose-500' : '')}">${formatNumBR(total)}</span>
                ${statusText}
              </div>
              <div class="relative w-full h-1 rounded-full bg-slate-500/15 overflow-visible">
                <div class="h-full rounded-full ${standing.barClass} transition-all" style="width:${pctBar}%"></div>
                <div title="Meta: ${formatCompactBR(meta)} pts" class="absolute top-[-2px] w-px h-2 bg-rose-500/80" style="left:${metaPos}%"></div>
              </div>
              ${stageNeedDesk ? `<p class="privacy-blur text-[10px] mt-1.5 tabular-nums ${stageNeedDesk.needsRec ? 'text-amber-500 font-medium' : 'text-muted'}">${escapeHTML(stageNeedDesk.shortLabel)}</p>` : ''}
            </td>
            <td class="py-3.5 px-5 text-right whitespace-nowrap">
              <div class="inline-flex items-center gap-1">
                <button type="button" onclick="toggleSuapSubjectExpand('${escapeHTML(subj.id)}')" aria-expanded="${isExpanded}" title="Expandir avaliações desta matéria"
                  class="px-2 py-1 rounded-lg text-xs font-medium ${isExpanded ? 'bg-teal-500/15 text-teal-500' : 'text-teal-500 hover:bg-teal-500/10'} transition">
                  ${isExpanded ? 'Ocultar' : 'Notas'}
                </button>
                <button type="button" onclick="openSubjectDetailModal('${escapeHTML(subj.id)}')" title="Gerenciar avaliações e importar do SUAP"
                  class="px-2 py-1 rounded-lg text-xs font-medium text-muted hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] transition">Detalhar</button>
                <button type="button" onclick="openSubjectModal('${escapeHTML(subj.id)}', 0)"
                  class="px-2 py-1 rounded-lg text-xs font-medium text-muted hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] transition">Editar</button>
                <button type="button" onclick="deleteSubject('${escapeHTML(subj.id)}')" title="Remover disciplina"
                  class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-xs text-muted hover:text-rose-500 hover:bg-rose-500/10 transition">✕</button>
              </div>
            </td>
          </tr>
          ${isExpanded ? `
            <tr class="bg-[var(--bg-subtle)]/40">
              <td colspan="${stagesCount + 3}" class="px-5 py-3.5">
                ${renderInlineSubjectGradesPanel(subj, stagesCount, meta)}
              </td>
            </tr>
          ` : ''}
        `;
      }).join('');
    }

    /* ----- Modal de Edição de Notas (com Rec = 0 sempre por padrão) ----- */
    function openSubjectModal(subjectId, focusStageIdx = 0) {
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const subj = subjectId ? state.subjects.find(s => s.id === subjectId) : null;

      document.getElementById('modal-subject-title').textContent = subj ? `Editar — ${subj.name}` : 'Nova Disciplina';
      document.getElementById('subj-id').value = subj ? subj.id : '';
      document.getElementById('subj-name').value = subj ? subj.name : '';

      const stages = subj ? subj.stages : makeDefaultStages();
      document.getElementById('subj-stages-inputs').innerHTML = Array.from({ length: stagesCount }, (_, i) => {
        const st = stages[i] || { nota: 0, rec: 0 };
        return `
          <div class="p-2.5 rounded-xl surface-subtle grid grid-cols-12 items-center gap-2">
            <span class="col-span-3 text-xs font-extrabold">${getPeriodName(i, stagesCount)}</span>
            <div class="col-span-3">
              <input id="subj-e${i}-nota" type="text" inputmode="decimal" placeholder="0,0"
                value="${st.nota>0 || st.suapGradePosted===true ? gradeNumber(st.nota) : ''}" oninput="updateSubjectModalLiveTotal()"
                class="w-full px-2 py-1.5 rounded-lg text-xs font-bold text-center surface-card outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div class="col-span-3">
              <input id="subj-e${i}-rec" type="text" inputmode="decimal" placeholder="0"
                value="${formatCompactBR(st.rec)}" oninput="updateSubjectModalLiveTotal()"
                class="w-full px-2 py-1.5 rounded-lg text-xs font-bold text-center surface-card outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div id="subj-e${i}-eff" class="col-span-3 text-right text-xs font-extrabold"></div>
          </div>
        `;
      }).join('');

      updateSubjectModalLiveTotal();
      openModal('modal-subject');
      setTimeout(() => {
        if (subj) document.getElementById(`subj-e${focusStageIdx}-nota`)?.select();
        else document.getElementById('subj-name')?.focus();
      }, 30);
    }

    function updateSubjectModalLiveTotal() {
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const meta = state.config.meta;
      let total = 0;

      for (let i = 0; i < stagesCount; i++) {
        const nota = Math.max(0, parseNumOrNull(document.getElementById(`subj-e${i}-nota`)?.value) ?? 0);
        const rec = Math.max(0, parseRecZeroDefault(document.getElementById(`subj-e${i}-rec`)?.value));
        const ev = evaluateTrimester({ nota, rec });
        total += ev.effective;

        const effEl = document.getElementById(`subj-e${i}-eff`);
        if (effEl) {
          effEl.innerHTML = ev.usedRec
            ? `<span class="text-emerald-500">${formatNumBR(ev.effective)} <span class="text-[9px] px-1 py-0.5 rounded bg-emerald-500/20">REC</span></span>`
            : `<span>${formatNumBR(ev.effective)}</span>`;
        }
      }

      total = Math.round(total * 100) / 100;
      const totEl = document.getElementById('subj-live-total');
      const statusEl = document.getElementById('subj-live-status');
      totEl.textContent = formatNumBR(total);
      totEl.className = 'text-2xl font-extrabold ' + (total >= meta ? 'text-emerald-500' : 'text-indigo-500');
      statusEl.textContent = total >= meta
        ? `Aprovado! (${formatNumBR(total - meta)} pts acima da meta de ${formatCompactBR(meta)})`
        : `Faltam ${formatNumBR(meta - total)} pts para atingir a meta de ${formatCompactBR(meta)} pts.`;
    }

    function saveSubjectForm(ev) {
      ev.preventDefault();
      const id = document.getElementById('subj-id').value;
      const name = document.getElementById('subj-name').value.trim();
      if (!name) return;

      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const existing = id ? state.subjects.find(s => s.id === id) : null;
      const stages = existing ? existing.stages.map(x => ({ ...x })) : makeDefaultStages();

      for (let i = 0; i < stagesCount; i++) {
        const nota = Math.max(0, parseNumOrNull(document.getElementById(`subj-e${i}-nota`)?.value) ?? 0);
        const rec = Math.max(0, parseRecZeroDefault(document.getElementById(`subj-e${i}-rec`)?.value));
        if (nota > 100 || rec > 100) {
          showToast(`Os valores do ${getPeriodName(i, stagesCount)} devem estar entre 0 e 100.`, 'warn');
          return;
        }
        stages[i] = {
          ...stages[i],
          suapGradePosted: parseNumOrNull(document.getElementById(`subj-e${i}-nota`)?.value)!==null,
          nota,
          rec,
          faltas: stages[i]?.faltas ?? null,
          items: Array.isArray(stages[i]?.items) ? stages[i].items : []
        };
      }

      if (existing) {
        existing.name = name;
        existing.stages = stages;
        showToast('Notas atualizadas com sucesso!', 'success');
      } else {
        state.subjects.push({ id: uid(), name, meta: {}, stages });
        showToast('Disciplina adicionada!', 'success');
      }

      saveState();
      closeModal('modal-subject');
      renderAll();
    }

    async function deleteSubject(id) {
      const idx = state.subjects.findIndex(s => s.id === id);
      if (idx === -1) return;
      const subj = state.subjects[idx];
      const ok = await openConfirmDialog('Excluir disciplina', `Deseja remover "${subj.name}" do boletim?`);
      if (!ok) return;
      const snapshotSubj = JSON.parse(JSON.stringify(subj));
      const linkedTaskIds = state.tasks.filter(t => t.subjectId === id).map(t => t.id);
      state.subjects.splice(idx, 1);
      state.tasks.forEach(t => { if (t.subjectId === id) t.subjectId = ''; });
      saveState();
      renderAll();
      showToast(`"${snapshotSubj.name}" removida.`, 'info', {
        actionLabel: 'Desfazer',
        onAction: () => {
          state.subjects.splice(Math.min(idx, state.subjects.length), 0, snapshotSubj);
          state.tasks.forEach(t => { if (linkedTaskIds.includes(t.id)) t.subjectId = snapshotSubj.id; });
          saveState();
          renderAll();
          showToast('Disciplina restaurada.', 'success', { duration: 2200 });
        }
      });
    }

    /* ----- Detalhar Notas e Diário da Disciplina (Estilo SUAP) ----- */
    let currentDetailSubjectId = '';
    const gradeDrafts=new Map();

    let editingDetailItemKey = null;

    function round2(n) {
      return Math.round((Number(n) || 0) * 100) / 100;
    }

    function analyzeItemDistribution(it) {
      const rawMax = parseNumOrNull(it?.max);
      const rawPeso = parseNumOrNull(it?.peso);
      const maxVal = rawMax !== null && rawMax > 0 ? round2(rawMax) : (rawPeso !== null && rawPeso > 0 ? round2(rawPeso) : null);
      const notaVal = parseNumOrNull(it?.nota);

      if (notaVal === null) {
        return {
          status: 'pending',
          notaVal: null,
          maxVal,
          hasMax: maxVal !== null,
          gained: 0,
          lost: 0,
          bonus: 0,
          pending: maxVal !== null ? maxVal : 0,
          pct: null
        };
      }

      const gained = round2(Math.max(0, notaVal));
      const lost = maxVal !== null ? round2(Math.max(0, maxVal - gained)) : null;
      const bonus = maxVal !== null && gained > maxVal ? round2(gained - maxVal) : 0;
      const pct = maxVal !== null && maxVal > 0 ? Math.min(100, Math.round((gained / maxVal) * 100)) : null;
      const status = maxVal === null
        ? 'graded_nomax'
        : (lost === 0 ? 'perfect' : (pct >= 60 ? 'good' : 'loss'));

      return {
        status,
        notaVal: gained,
        maxVal,
        hasMax: maxVal !== null,
        gained,
        lost,
        bonus,
        pending: 0,
        pct
      };
    }

    function analyzeStageDistribution(stage, stageIdx = 0, stagesCount = 3, metaPts = 60) {
      const rawItems = Array.isArray(stage?.items) ? stage.items : [];
      const customMax = parseNumOrNull(stage?.maxPoints);
      const stageCeiling = customMax !== null && customMax > 0
        ? round2(customMax)
        : getDefaultStageMaxPoints(stageIdx, stagesCount, metaPts);
      const ev = evaluateTrimester(stage);

      if (rawItems.length > 0) {
        let gradedCount = 0;
        let pendingCount = 0;
        let distributed = 0;
        let evaluatedMax = 0;
        let gained = 0;
        let lost = 0;
        let pending = 0;
        let biggestLoss = null;
        let biggestGain = null;

        const items = rawItems.map(it => {
          const dist = analyzeItemDistribution(it);
          if (dist.maxVal !== null) distributed = round2(distributed + dist.maxVal);
          if (dist.status === 'pending') {
            pendingCount++;
            pending = round2(pending + dist.pending);
          } else {
            gradedCount++;
            gained = round2(gained + dist.gained);
            if (dist.maxVal !== null) {
              evaluatedMax = round2(evaluatedMax + dist.maxVal);
              lost = round2(lost + (dist.lost || 0));
            }
            if ((dist.lost || 0) > 0 && (!biggestLoss || dist.lost > biggestLoss.dist.lost)) {
              biggestLoss = { item: it, dist };
            }
            if (dist.gained > 0 && (!biggestGain || dist.gained > biggestGain.dist.gained)) {
              biggestGain = { item: it, dist };
            }
          }
          return { item: it, dist };
        });

        const undistributed = distributed > 0 ? round2(Math.max(0, stageCeiling - distributed)) : 0;
        const poolMax = round2(Math.max(stageCeiling, distributed));
        const inPlay = round2(pending + undistributed);
        const pct = evaluatedMax > 0 ? Math.min(100, Math.round((gained / evaluatedMax) * 100)) : null;

        return {
          source: 'items',
          hasItems: true,
          stageCeiling,
          hasCustomCeiling: customMax !== null && customMax > 0,
          poolMax,
          undistributed,
          inPlay,
          count: rawItems.length,
          gradedCount,
          pendingCount,
          distributed,
          evaluatedMax,
          gained,
          lost,
          pending,
          pct,
          hasDistribution: true,
          hasValues: distributed > 0 || stageCeiling > 0,
          biggestLoss,
          biggestGain,
          items
        };
      }

      // Distribuição automática pelas notas do Boletim x valor da etapa (ex.: 30 / 35 / 35)
      const hasGrade = ev.effective > 0 || ev.didRec;
      if (hasGrade) {
        const gained = round2(ev.effective);
        const effectiveCeiling = round2(Math.max(stageCeiling, gained));
        const lost = round2(Math.max(0, effectiveCeiling - gained));
        const pct = effectiveCeiling > 0 ? Math.min(100, Math.round((gained / effectiveCeiling) * 100)) : null;
        return {
          source: 'boletim',
          hasItems: false,
          stageCeiling,
          hasCustomCeiling: customMax !== null && customMax > 0,
          poolMax: effectiveCeiling,
          undistributed: 0,
          inPlay: 0,
          count: 0,
          gradedCount: 0,
          pendingCount: 0,
          distributed: effectiveCeiling,
          evaluatedMax: effectiveCeiling,
          gained,
          lost,
          pending: 0,
          pct,
          hasDistribution: true,
          hasValues: true,
          biggestLoss: null,
          biggestGain: null,
          items: []
        };
      }

      return {
        source: 'pending_stage',
        hasItems: false,
        stageCeiling,
        hasCustomCeiling: customMax !== null && customMax > 0,
        poolMax: stageCeiling,
        undistributed: 0,
        inPlay: stageCeiling,
        count: 0,
        gradedCount: 0,
        pendingCount: 0,
        distributed: stageCeiling,
        evaluatedMax: 0,
        gained: 0,
        lost: 0,
        pending: stageCeiling,
        pct: null,
        hasDistribution: true,
        hasValues: true,
        biggestLoss: null,
        biggestGain: null,
        items: []
      };
    }

    function analyzeSubjectDistribution(subj, stagesCount = 3, metaPts = 60) {
      const countLimit = stagesCount === 4 ? 4 : 3;
      const periodWord = countLimit === 3 ? 'Trimestre' : 'Bimestre';
      const byStage = [];
      let count = 0;
      let gradedCount = 0;
      let pendingCount = 0;
      let detailedStagesCount = 0;
      let evaluatedStagesCount = 0;
      let pendingStagesCount = 0;
      let stageCeilingTotal = 0;
      let poolMax = 0;
      let distributed = 0;
      let evaluatedMax = 0;
      let gained = 0;
      let lost = 0;
      let pending = 0;
      let undistributed = 0;
      let inPlay = 0;
      const itemLosses = [];
      const itemGains = [];
      const stageLosses = [];
      const stageGains = [];

      for (let i = 0; i < countLimit; i++) {
        const sd = analyzeStageDistribution(subj?.stages?.[i], i, countLimit, metaPts);
        byStage.push(sd);
        count += sd.count;
        gradedCount += sd.gradedCount;
        pendingCount += sd.pendingCount;
        if (sd.hasItems) detailedStagesCount++;
        if (sd.evaluatedMax > 0) evaluatedStagesCount++;
        if (sd.source === 'pending_stage') pendingStagesCount++;
        stageCeilingTotal = round2(stageCeilingTotal + sd.stageCeiling);
        poolMax = round2(poolMax + sd.poolMax);
        distributed = round2(distributed + sd.distributed);
        evaluatedMax = round2(evaluatedMax + sd.evaluatedMax);
        gained = round2(gained + sd.gained);
        lost = round2(lost + sd.lost);
        pending = round2(pending + sd.pending);
        undistributed = round2(undistributed + sd.undistributed);
        inPlay = round2(inPlay + sd.inPlay);

        sd.items.forEach(entry => {
          if ((entry.dist.lost || 0) > 0) itemLosses.push({ stageIdx: i, item: entry.item, dist: entry.dist });
          if (entry.dist.gained > 0) itemGains.push({ stageIdx: i, item: entry.item, dist: entry.dist });
        });

        if (!sd.hasItems && sd.source === 'boletim') {
          const synthItem = { title: `${i + 1}º ${periodWord}` };
          if (sd.lost > 0) {
            stageLosses.push({ stageIdx: i, item: synthItem, dist: { lost: sd.lost, gained: sd.gained, maxVal: sd.poolMax } });
          }
          if (sd.gained > 0) {
            stageGains.push({ stageIdx: i, item: synthItem, dist: { lost: sd.lost, gained: sd.gained, maxVal: sd.poolMax } });
          }
        }
      }

      const earnedList = [];
      byStage.forEach((sd, i) => {
        if (sd.hasItems) {
          sd.items.forEach(entry => {
            if (entry.dist.status !== 'pending' && entry.dist.gained > 0) {
              earnedList.push({ stageIdx: i, item: entry.item, dist: entry.dist, isStage: false });
            }
          });
        } else if (sd.source === 'boletim' && sd.gained > 0) {
          earnedList.push({
            stageIdx: i,
            item: { title: `${i + 1}º ${periodWord}` },
            dist: { gained: sd.gained, maxVal: sd.poolMax, pct: sd.pct },
            isStage: true
          });
        }
      });

      const allLosses = (itemLosses.length ? itemLosses : stageLosses).sort((a, b) => b.dist.lost - a.dist.lost);
      const allGains = (itemGains.length ? itemGains : stageGains).sort((a, b) => b.dist.gained - a.dist.gained);
      const ceilingPattern = byStage.map(sd => formatCompactBR(sd.stageCeiling)).join(' / ');
      const pct = evaluatedMax > 0 ? Math.min(100, Math.round((gained / evaluatedMax) * 100)) : null;

      return {
        count,
        gradedCount,
        pendingCount,
        detailedStagesCount,
        evaluatedStagesCount,
        pendingStagesCount,
        stageCeilingTotal,
        ceilingPattern,
        poolMax,
        distributed,
        evaluatedMax,
        gained,
        lost,
        pending,
        undistributed,
        inPlay,
        pct,
        hasDetailedItems: count > 0,
        hasDistribution: true,
        hasValues: poolMax > 0,
        biggestLoss: allLosses[0] || null,
        biggestGain: allGains[0] || null,
        topLosses: allLosses.slice(0, 3),
        topGains: allGains.slice(0, 3),
        earnedList,
        byStage
      };
    }

    let expandedSuapSubjects = new Set();
    let expandedSuapStageBySubj = {};

    function toggleSuapSubjectExpand(subjectId) {
      if (!subjectId) return;
      if (expandedSuapSubjects.has(subjectId)) {
        expandedSuapSubjects.delete(subjectId);
      } else {
        expandedSuapSubjects.add(subjectId);
        const subj = state.subjects.find(s => s.id === subjectId);
        if (subj) {
          const lastSyncMs = subj.meta?.detailSyncedAt ? Date.parse(subj.meta.detailSyncedAt) : 0;
          if (!lastSyncMs || Date.now() - lastSyncMs > 10 * 60 * 1000) {
            if (getSessionToken('suap')) syncSubjectDetailFromSuap(subj.id, false).catch(() => {
          if (currentDetailSubjectId === subj.id) document.getElementById('detail-feedback').textContent = 'Consulta indisponível. Cole a tabela do SUAP ou adicione as avaliações abaixo.';
        });
          }
        }
      }
      renderSuapTab();
    }

    function setExpandedSuapStage(subjectId, stageIdx) {
      expandedSuapStageBySubj[subjectId] = stageIdx;
      renderSuapTab();
    }

    function isRecoveryItemTitle(title) {
      return /^recupera/i.test(normalizeText(title || ''));
    }



    function importForSubject(id,i) {
      if (!state.subjects.some(s=>s.id===id)) return;
      openSubjectDetailModal(id);
      selectGradePeriod(i);
      pasteForPeriod(i);
    }
    function gradeNumber(value) {
      return Number(value).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2});
    }
    function gradeTarget(meta) {
      return Number(meta)/(Number(meta)<=10 ? 10 : 100);
    }
    function gradeCells(title, score, max, meta, controls='') {
      const valid = score != null && max > 0;
      const needed = max > 0 ? Math.ceil(max * gradeTarget(meta) * 100 - 1e-8)/100 : null;
      const pass = valid && score + 1e-8 >= needed;
      const minimum = needed==null?'':'<small class="pts-minimum">Mín. '+gradeNumber(needed)+'</small>';
      const label = score == null ? 'Pendente' : !valid ? 'Sem valor' : pass ? 'Na média' : 'Abaixo da média';
      const tone = valid ? (pass ? 'pts-ok' : 'pts-low') : 'pts-none';
      return '<tr data-activity-state="'+(score==null?'pending':'posted')+'"><th scope="row">'+escapeHTML(title)+controls+'</th><td data-label="Nota" class="privacy-blur"><span class="pts-pill '+tone+'">'+(score==null?'—':gradeNumber(score))+'</span></td><td data-label="Vale">'+(max>0?gradeNumber(max):'—')+'</td><td data-label="Situação" class="privacy-blur"><span class="pts-status '+tone+'">'+label+'</span>'+minimum+'</td></tr>';
    }
    function gradeTable(items, meta, rows, recovery='') {
      const graded=items.filter(x=>x.dist.notaVal!==null && !isRecoveryItemTitle(x.item.title));
      const got=round2(graded.reduce((sum,x)=>sum+x.dist.notaVal,0));
      const max=graded.every(x=>x.dist.hasMax)?round2(graded.reduce((sum,x)=>sum+x.dist.maxVal,0)):null;
      const footer=graded.length ? '<tfoot>'+gradeCells('Total lançado',got,max,meta)+'</tfoot>' : '';
      const pct=gradeTarget(meta)*100;
      return '<div class="pts-sheet"><table><thead><tr><th>Atividade</th><th>Nota</th><th>Vale</th><th>Situação</th></tr></thead><tbody>'+rows+recovery+'</tbody>'+footer+'</table>'+
        '<div class="pts-caption privacy-blur">Média: '+formatCompactBR(pct)+'%'+(max>0?' · Mínimo: '+gradeNumber(max*gradeTarget(meta))+' pts · Aproveitamento: '+gradeNumber(got*100/max)+'%':'')+'</div></div>';
    }
    function renderEarnedActivitiesList(subj, stageIdx, stagesCount, metaPts, opts = {}) {
      const editable = Boolean(opts.editable);
      const st = subj?.stages?.[stageIdx] || { nota: 0, rec: 0, faltas: null, maxPoints: null, items: [] };
      const ev = evaluateTrimester(st);
      const sd = analyzeStageDistribution(st, stageIdx, stagesCount, metaPts);
      const periodShort = stagesCount === 3 ? 'Trimestre' : 'Bimestre';

      // Filtra linhas vazias de Recuperação que não pontuaram (e qualquer item legado do AVA)
      const visibleItems = sd.items.filter(({ item, dist }) =>
        !isLegacyAvaStageItem(item) && !(isRecoveryItemTitle(item.title) && dist.status === 'pending')
      );

      if (!visibleItems.length && !ev.didRec) {
        return '<p class="grade-empty">Nenhuma atividade salva nesta etapa.</p>';
      }

      const rowsHtml = visibleItems.map(({ item: it, dist }) => {
        const editKey = `${stageIdx}:${it.id}`;
        if (editable && editingDetailItemKey === editKey) {
          return `
            <tr><td colspan="4" class="p-2.5">
              <form onsubmit="saveEditDetailItem(event, ${stageIdx}, '${escapeHTML(it.id)}')" class="grid grid-cols-12 gap-1.5 items-center">
                <input name="title" type="text" required value="${escapeHTML(it.title)}" placeholder="O que você fez (ex.: Prova 1, Lista...)"
                  class="col-span-12 sm:col-span-5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium surface-card outline-none focus:ring-1 focus:ring-teal-500" />
                <input name="max" type="text" inputmode="decimal" value="${dist.maxVal !== null ? gradeNumber(dist.maxVal) : ''}" placeholder="Valor (pts)"
                  class="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg text-[11px] text-center surface-card outline-none focus:ring-1 focus:ring-teal-500" />
                <input name="nota" type="text" inputmode="decimal" value="${dist.notaVal !== null ? gradeNumber(dist.notaVal) : ''}" placeholder="Ganhou"
                  class="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg text-[11px] text-center font-semibold surface-card outline-none focus:ring-1 focus:ring-teal-500" />
                <div class="col-span-4 sm:col-span-3 flex items-center justify-end gap-1">
                  <button type="submit" class="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-teal-600 hover:bg-teal-500 text-white">Salvar</button>
                  <button type="button" onclick="cancelEditDetailItem()" class="px-2.5 py-1.5 rounded-lg text-[11px] text-muted surface-subtle">✕</button>
                </div>
              </form>
            </td></tr>
          `;
        }


        const controls = editable ? `<div class="pts-actions">
          <button type="button" onclick="startEditDetailItem(${stageIdx},'${escapeHTML(it.id)}')">${dist.status==='pending'?'Lançar':'Editar'}</button>
          <button type="button" aria-label="Remover atividade" onclick="deleteDetailAssessmentItem(${stageIdx},'${escapeHTML(it.id)}')">×</button></div>` : '';
        return gradeCells(it.title,dist.notaVal,dist.maxVal,metaPts,controls);
      }).join('');
      const rec = ev.didRec && !visibleItems.some(x=>isRecoveryItemTitle(x.item.title)) ? gradeCells('Recuperação',ev.rec,sd.stageCeiling,metaPts) : '';
      return gradeTable(visibleItems,metaPts,rowsHtml,rec);
    }

    function renderInlineSubjectGradesPanel(subj, stagesCount, metaPts) {
      const periodShort = stagesCount === 3 ? 'Trim' : 'Bim';
      let activeStage = expandedSuapStageBySubj[subj.id];
      if (activeStage === undefined || activeStage < 0 || activeStage >= stagesCount) {
        const firstWithItems = Array.from({ length: stagesCount }, (_, i) => i)
          .find(i => Array.isArray(subj.stages[i]?.items) && subj.stages[i].items.length > 0);
        const firstWithGrade = Array.from({ length: stagesCount }, (_, i) => i)
          .find(i => evaluateTrimester(subj.stages[i]).effective > 0);
        activeStage = firstWithItems !== undefined ? firstWithItems : (firstWithGrade !== undefined ? firstWithGrade : 0);
      }

      const stageTabs = Array.from({ length: stagesCount }, (_, i) => {
        const countItems = Array.isArray(subj.stages[i]?.items) ? subj.stages[i].items.length : 0;
        const isActive = i === activeStage;
        return `
          <button type="button" onclick="setExpandedSuapStage('${escapeHTML(subj.id)}', ${i})"
            class="px-2.5 py-1 rounded-lg text-[11px] whitespace-nowrap transition ${isActive ? 'bg-[var(--bg-hover)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]'}">
            ${i + 1}º ${periodShort}${countItems > 0 ? ` (${countItems})` : ''}
          </button>
        `;
      }).join('');

      return `
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1">
              ${stageTabs}
            </div>
            <button type="button" onclick="openSubjectDetailModal('${escapeHTML(subj.id)}')"
              class="text-[11px] text-muted hover:text-teal-500 font-medium transition whitespace-nowrap">
              Detalhar →
            </button>
          </div>
          ${renderEarnedActivitiesList(subj, activeStage, stagesCount, metaPts, { editable: false })}
          <div class="flex flex-wrap gap-3 items-center text-xs">
            <button type="button" class="font-semibold text-teal-500 py-2" onclick="importForSubject('${escapeHTML(subj.id)}',${activeStage})">Colar avaliações do ${getPeriodName(activeStage,stagesCount)}</button>
            <button type="button" class="text-muted py-2" onclick="openSubjectModal('${escapeHTML(subj.id)}',${activeStage})">Editar nota</button>
          </div>
        </div>
      `;
    }

    function openSubjectDetailModal(subjectId) {
      if (!state.subjects.length) {
        showToast('Importe ou sincronize suas disciplinas primeiro para ver os detalhes.', 'warn');
        return;
      }
      editingDetailItemKey = null;
      const sel = document.getElementById('detail-subject-select');
      if (sel) {
        sel.innerHTML = state.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`).join('');
      }
      const targetId = subjectId && state.subjects.some(s => s.id === subjectId) ? subjectId : state.subjects[0].id;
      if (sel) sel.value = targetId;
      loadSubjectDetail(targetId);
      openModal('modal-detail');
      const scroller = document.querySelector('#modal-detail .overflow-y-auto');
      if (scroller) scroller.scrollTop = 0;
    }

    function loadSubjectDetail(subjectId) {
      const subj = state.subjects.find(s => s.id === subjectId);
      if (!subj) return;
      const area=document.getElementById('detail-paste-area');
      const mode=document.getElementById('detail-paste-stage');
      if(currentDetailSubjectId && area.value?.trim()){
        gradeDrafts.set(currentDetailSubjectId,{text:area.value,mode:mode.value});
      } else if(currentDetailSubjectId) gradeDrafts.delete(currentDetailSubjectId);
      currentDetailSubjectId = subj.id;
      const periods = state.config.stages === 4 ? 4 : 3;
      document.getElementById('detail-paste-stage').innerHTML = '<option value="auto">Detectar pelo título da etapa</option>' +
        Array.from({length: periods}, (_,i) => '<option value="' + i + '">' + getPeriodName(i, periods) + '</option>').join('');
      document.getElementById('detail-paste-area').value = '';
      document.getElementById('detail-paste-details').open = false;
      document.getElementById('detail-paste-preview').textContent='';
      document.getElementById('detail-feedback').textContent = '';
      const draft=gradeDrafts.get(subj.id);
      if(draft) {
        area.value=draft.text;
        if(draft.mode!=='auto' && +draft.mode<periods) expandedSuapStageBySubj[subj.id]=+draft.mode;
        mode.value=draft.mode==='auto'||Number(draft.mode)<periods?draft.mode:'auto';
        document.getElementById('detail-paste-details').closest('.grade-tools').open=true;
        document.getElementById('detail-paste-details').open=true;
        previewGradesPaste();
      }
      editingDetailItemKey = null;
      renderSubjectDetailModal();

      // Se tiver sessão SUAP ativa (e ainda não buscou recentemente), consulta detalhes da turma virtual
      const lastSyncMs = subj.meta?.detailSyncedAt ? Date.parse(subj.meta.detailSyncedAt) : 0;
      if (getSessionToken('suap') && (!lastSyncMs || Date.now() - lastSyncMs > 10 * 60 * 1000)) {
        syncSubjectDetailFromSuap(subj.id, false);
      }
    }

    function editSubjectFromDetail(stageIdx = 0) {
      const id = currentDetailSubjectId;
      closeModal('modal-detail');
      if (id) openSubjectModal(id, stageIdx);
    }

    function updateStageMaxPoints(stageIdx, rawValue) {
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj || !subj.stages[stageIdx]) return;
      const trimmed = String(rawValue ?? '').trim();
      if (!trimmed) {
        subj.stages[stageIdx].maxPoints = null;
      } else {
        const parsed = parseNumOrNull(trimmed);
        if (parsed === null || parsed <= 0 || parsed > 100) {
          showToast('Informe um valor entre 1 e 100 pontos para a etapa.', 'warn');
          renderSubjectDetailModal();
          return;
        }
        subj.stages[stageIdx].maxPoints = round2(parsed);
      }
      saveState();
      renderSubjectDetailModal();
      renderSuapTab();
    }

    function focusDetailPasteBox() {
      const det = document.getElementById('detail-paste-details');
      const area = document.getElementById('detail-paste-area');
      if (det) {
        const tools = det.closest('.grade-tools');
        if (tools) tools.open = true;
        det.open = true;
      }
      if (area) {
        area.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => area.focus(), 180);
      }
    }

    async function pasteFromClipboardIntoDetail() {
      const det = document.getElementById('detail-paste-details');
      const area = document.getElementById('detail-paste-area');
      if (det) det.open = true;
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        focusDetailPasteBox();
        showToast('Cole manualmente no campo abaixo (Ctrl+V ou segurar para colar).', 'info');
        return;
      }
      try {
        const txt = await navigator.clipboard.readText();
        if (!txt || !txt.trim()) {
          focusDetailPasteBox();
          showToast('Área de transferência vazia. Copie a tabela da janela Detalhar do SUAP primeiro.', 'warn');
          return;
        }
        if (area) area.value = txt;
        importPastedSubjectDetail();
      } catch (_) {
        focusDetailPasteBox();
        showToast('Permissão de leitura automática negada pelo navegador. Cole no campo abaixo.', 'info');
      }
    }

    function loadSampleDistributionForCurrentSubject() {
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj) return;
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const metaPts = state.config.meta;
      const stage0Nota = evaluateTrimester(subj.stages[0]).nota;
      const stage1Nota = evaluateTrimester(subj.stages[1]).nota;

      // Gera uma distribuição realista coerente com a nota atual da matéria (padrão IFMG 30/35/35)
      const splitStage = (targetNota, defs) => {
        const totalMax = defs.reduce((a, d) => a + d.max, 0);
        if (targetNota <= 0) {
          return defs.map(d => ({
            id: uid(),
            sigla: d.sigla,
            title: d.title,
            tipo: d.tipo,
            data: d.data || '',
            max: d.max,
            peso: d.max,
            nota: null
          }));
        }
        let rem = round2(Math.min(targetNota, totalMax));
        return defs.map((d, idx) => {
          const isLast = idx === defs.length - 1;
          let got;
          if (isLast) {
            got = round2(Math.min(d.max, Math.max(0, rem)));
          } else {
            const ratio = Math.min(1, Math.max(0.45, (targetNota / totalMax) * (idx === 0 ? 0.88 : 1.08)));
            got = round2(Math.min(d.max, Math.min(rem, Math.round(d.max * ratio * 2) / 2)));
          }
          rem = round2(rem - got);
          return {
            id: uid(),
            sigla: d.sigla,
            title: d.title,
            tipo: d.tipo,
            data: d.data || '',
            max: d.max,
            peso: d.max,
            nota: got
          };
        });
      };

      const s0Max = getDefaultStageMaxPoints(0, stagesCount, metaPts);
      const s1Max = getDefaultStageMaxPoints(1, stagesCount, metaPts);
      const s2Max = getDefaultStageMaxPoints(2, stagesCount, metaPts);

      subj.stages[0].items = splitStage(stage0Nota > 0 ? stage0Nota : round2(s0Max * 0.75), [
        { sigla: 'P1', title: 'Prova Escrita 1', tipo: 'Prova', max: round2(s0Max * 0.5) },
        { sigla: 'T1', title: 'Trabalho Prático', tipo: 'Trabalho', max: round2(s0Max * 0.33) },
        { sigla: 'L1', title: 'Listas e Atividades', tipo: 'Atividade', max: round2(s0Max - round2(s0Max * 0.5) - round2(s0Max * 0.33)) }
      ]);

      subj.stages[1].items = splitStage(stage1Nota > 0 ? stage1Nota : round2(s1Max * 0.74), [
        { sigla: 'P2', title: 'Prova Escrita 2', tipo: 'Prova', max: round2(s1Max * 0.43) },
        { sigla: 'S2', title: 'Seminário em Grupo', tipo: 'Seminário', max: round2(s1Max * 0.29) },
        { sigla: 'L2', title: 'Exercícios Avaliativos', tipo: 'Atividade', max: round2(s1Max - round2(s1Max * 0.43) - round2(s1Max * 0.29)) }
      ]);

      if (stagesCount >= 3) {
        const s2Nota = evaluateTrimester(subj.stages[2]).nota;
        const p3Max = round2(s2Max * 0.57);
        const prMax = round2(s2Max - p3Max);
        subj.stages[2].items = s2Nota > 0
          ? splitStage(s2Nota, [
              { sigla: 'P3', title: 'Prova Final da Etapa', tipo: 'Prova', max: p3Max },
              { sigla: 'PR', title: 'Projeto Integrador', tipo: 'Projeto', max: prMax }
            ])
          : [
              { id: uid(), sigla: 'P3', title: 'Prova Final da Etapa', tipo: 'Prova', data: '', max: p3Max, peso: p3Max, nota: null },
              { id: uid(), sigla: 'PR', title: 'Projeto Integrador', tipo: 'Projeto', data: '', max: prMax, peso: prMax, nota: null }
            ];
      }

      saveState();
      renderSubjectDetailModal();
      renderSuapTab();
      showToast('Distribuição de exemplo carregada. Você pode editar ou remover cada avaliação.', 'success');
    }


    function filterDetailGrades(stageIndex, filter = 'all') {
      const stage = document.getElementById('detail-stage-' + stageIndex);
      if (!stage) return;
      const rows = Array.from(stage.querySelectorAll('tbody [data-activity-state]'));
      const filters = stage.querySelector('.grade-filters');
      filters.hidden = rows.length === 0;
      const buttons = Array.from(filters.querySelectorAll('button'));
      const counts = {
        all: rows.length,
        posted: rows.filter(row => row.dataset.activityState === 'posted').length,
        pending: rows.filter(row => row.dataset.activityState === 'pending').length
      };
      if (!counts[filter]) filter = 'all';
      for (const button of buttons) {
        const value = button.dataset.gradeFilter;
        button.setAttribute('aria-pressed', String(value === filter));
        button.querySelector('span').textContent = counts[value] || '';
        button.disabled = value !== 'all' && counts[value] === 0;
      }
      for (const row of rows) row.hidden = filter !== 'all' && row.dataset.activityState !== filter;
      const total = stage.querySelector('.pts-sheet tfoot');
      if (total) total.hidden = filter === 'pending';
      const caption = stage.querySelector('.pts-caption');
      if (caption) caption.hidden = filter === 'pending';
    }

    function openGradeStageTools(index) {
      const tools = document.querySelector('#detail-stage-' + index + ' .grade-stage-tools');
      if (!tools) return;
      tools.open = true;
      tools.scrollIntoView({ block: 'nearest' });
      tools.querySelector('summary')?.focus({ preventScroll: true });
    }

    function selectGradePeriod(i) {
      expandedSuapStageBySubj[currentDetailSubjectId]=i;
      const mode = document.getElementById('detail-paste-stage').value;
      const preview = document.getElementById('detail-paste-preview');
      const hasDraft = !!document.getElementById('detail-paste-area').value?.trim();
      const other = hasDraft && mode!=='auto' && mode!==String(i);
      if(!hasDraft) document.getElementById('detail-paste-stage').value=String(i);
      preview.hidden=other;
      if(other) document.getElementById('detail-paste-details').open=false;
      const box=document.getElementById('detail-stages-box');
      if(box?.children) Array.from(box.children).forEach((card,n)=>card.hidden=n!==i);
      filterDetailGrades(i, 'all');
      const tabs=document.getElementById('detail-trimesters-grid');
      tabs?.querySelectorAll?.('button').forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
    }

    function pasteForPeriod(i) {
      const mode=document.getElementById('detail-paste-stage');
      if(document.getElementById('detail-paste-area').value.trim() && mode.value!==String(i)){
        if(mode.value!=='auto') selectGradePeriod(Number(mode.value));
        focusDetailPasteBox();
        showToast('Há uma prévia nesta matéria. Confira a etapa antes de importar.', 'info');
        return;
      }
      selectGradePeriod(i);
      mode.value=String(i);
      previewGradesPaste();
      focusDetailPasteBox();
    }
    function renderSubjectDetailModal() {
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj) return;
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const metaPts = state.config.meta;
      const total = getSubjectTotal(subj);
      const approved = total >= metaPts;
      const diffPts = Math.round((metaPts - total) * 10) / 10;
      const m = subj.meta || {};
      const subjDist = analyzeSubjectDistribution(subj, stagesCount, metaPts);


      const suapLink = document.getElementById('detail-open-suap-link');
      if (suapLink) {
        const suapBase = normalizeUrl(state.config.suapUrl, 'https://suap.ifmg.edu.br/accounts/login/?next=/').replace(/\/accounts\/login.*$/i, '');
        suapLink.href = m.codigoDiario ? `${suapBase}/edu/turma_virtual/${encodeURIComponent(m.codigoDiario)}/` : normalizeUrl(state.config.suapUrl, 'https://suap.ifmg.edu.br/accounts/login/?next=/');
      }

      const absInfo = computeSubjectAbsenceMargin(subj);
      const standing = evaluateSubjectAcademicStanding(subj, stagesCount, metaPts);
      const stageNeed = computeSubjectStageNeedSummary(subj, stagesCount, metaPts);
      const faltasShow = absInfo.curFaltas;
      const freqShow = m.freqPct !== null && m.freqPct !== undefined ? `${formatCompactBR(m.freqPct)}%` : '—';

      document.getElementById('detail-summary-box').innerHTML = `
        <div class="p-3 rounded-xl surface-subtle space-y-1">
          <p class="text-[10px] font-medium text-muted uppercase tracking-wide">Soma acumulada</p>
          <p class="privacy-blur text-xl font-semibold tabular-nums ${standing.approved ? 'text-emerald-500' : (standing.status === 'risk_absence' ? 'text-rose-500' : '')}">${formatNumBR(total)} <span class="text-xs text-muted font-normal">pts</span></p>
          <p class="text-[11px] font-medium ${standing.toneClass}">
            ${escapeHTML(standing.detailText)}
          </p>
          ${stageNeed ? `<p class="privacy-blur text-[10px] leading-snug ${stageNeed.needsRec ? 'text-amber-500 font-medium' : 'text-teal-500 font-medium'}">${escapeHTML(stageNeed.label)}</p>` : ''}
        </div>

        <div class="p-3 rounded-xl surface-subtle space-y-1">
          <div class="flex items-center justify-between gap-1">
            <p class="text-[10px] font-medium text-muted uppercase tracking-wide">Frequência e margem</p>
            <div class="inline-flex items-center gap-1">
              <button type="button" onclick="adjustSubjectFaltasQuick('${escapeHTML(subj.id)}', -1)" title="Diminuir 1 falta"
                class="w-5 h-5 rounded-md surface-card text-[11px] font-bold text-muted hover:text-[var(--text-main)] transition">−</button>
              <button type="button" onclick="adjustSubjectFaltasQuick('${escapeHTML(subj.id)}', 1)" title="Registrar +1 falta"
                class="px-1.5 h-5 rounded-md surface-card text-[10px] font-bold text-teal-500 hover:border-teal-500/50 transition">+1 falta</button>
            </div>
          </div>
          <p class="privacy-blur text-xl font-semibold tabular-nums">${freqShow}</p>
          <p class="text-[11px] text-muted truncate tabular-nums">
            ${faltasShow !== null ? `${formatCompactBR(faltasShow)} falta(s)` : '0 faltas'}${m.cargaHoraria ? ` · CH ${formatCompactBR(m.cargaHoraria)}h` : ''}${m.aulasDadas ? ` (${formatCompactBR(m.aulasDadas)} aulas)` : ''}
          </p>
          ${absInfo.hasTotal ? `
            <p class="privacy-blur text-[10px] font-medium tabular-nums ${absInfo.exceeded ? 'text-rose-500' : (absInfo.critical ? 'text-amber-500' : 'text-emerald-500')}">
              ${absInfo.exceeded
                ? `Limite excedido em ${Math.abs(absInfo.remaining)} aula(s) (máx. ${absInfo.maxFaltas})`
                : `Podem faltar ${absInfo.remaining} de ${absInfo.maxFaltas} aulas`}
            </p>` : ''}
        </div>

        <div class="col-span-2 sm:col-span-1 p-3 rounded-xl surface-subtle space-y-1">
          <p class="text-[10px] font-medium text-muted uppercase tracking-wide">Diário e situação</p>
          <p class="text-sm font-semibold truncate ${standing.status === 'risk_absence' ? 'text-rose-500' : ''}">${escapeHTML(standing.status === 'risk_absence' ? 'Risco por Faltas' : (m.situacao || standing.badgeText))}</p>
          <p class="text-[11px] text-muted truncate">
            ${m.codigoDiario ? `Diário #${escapeHTML(m.codigoDiario)}` : 'Registro local'}${m.professores ? ` · ${escapeHTML(m.professores)}` : ''}
          </p>
        </div>
      `;

      const trimGridEl = document.getElementById('detail-trimesters-grid');
      if(trimGridEl) trimGridEl.innerHTML='<div class="period-switch">'+subjDist.byStage.map((sd,i)=>
        '<button type="button" onclick="selectGradePeriod('+i+')">'+getPeriodName(i,stagesCount)+'<span>'+sd.count+' '+(sd.count===1?'atividade':'atividades')+'</span></button>'
      ).join('')+'</div>';
      const chosen=expandedSuapStageBySubj[subj.id];
      const initial = Number.isInteger(chosen) && chosen<stagesCount ? chosen : Math.max(0,subjDist.byStage.findIndex(sd=>sd.count>0));

      document.getElementById('detail-stages-box').innerHTML = Array.from({ length: stagesCount }, (_, i) => {
        const st = subj.stages[i] || { nota: 0, rec: 0, faltas: null, maxPoints: null, items: [] };
        const ev = evaluateTrimester(st);
        const sd = subjDist.byStage[i] || analyzeStageDistribution(st, i, stagesCount, metaPts);
        const fullPeriodName = stagesCount === 3 ? `${i + 1}º Trimestre` : `${i + 1}º Bimestre`;

        const tableHtml = renderEarnedActivitiesList(subj, i, stagesCount, metaPts, { editable: true });

        return `
          <div id="detail-stage-${i}" class="grade-stage space-y-3">
            <div class="grade-period-overview">
              <div>
                <p class="grade-stage-title">${fullPeriodName}</p>
                ${st.faltas != null ? `<small>${formatCompactBR(st.faltas)} falta(s)</small>` : ''}
              </div>
              <div class="grade-period-score privacy-blur">
                <small>Boletim${ev.usedRec ? ' · Rec.' : ''}</small>
                <strong>${ev.effective > 0 || st.suapGradePosted === true ? gradeNumber(ev.effective) : '—'} <span>/ ${formatCompactBR(sd.stageCeiling)}</span></strong>
              </div>
            </div>
            <div class="grade-list-toolbar">
              <div class="grade-filters" role="group" aria-label="Filtrar avaliações">
                <button type="button" data-grade-filter="all" onclick="filterDetailGrades(${i}, 'all')">Todas <span></span></button>
                <button type="button" data-grade-filter="posted" onclick="filterDetailGrades(${i}, 'posted')">Lançadas <span></span></button>
                <button type="button" data-grade-filter="pending" onclick="filterDetailGrades(${i}, 'pending')">Pendentes <span></span></button>
              </div>
              <button type="button" class="grade-manage" onclick="openGradeStageTools(${i})">Editar etapa</button>
            </div>

            ${tableHtml}
            <details class="grade-tools grade-stage-tools" ${editingDetailItemKey?.startsWith(i+':') ? 'open' : ''}>
              <summary>Editar notas, adicionar ou colar atividades</summary>
              <div class="flex flex-wrap items-center gap-2 text-[11px]">
                <label class="inline-flex items-center gap-1 text-muted" title="Total de pontos que vale o ${fullPeriodName}">
                  <span>Vale</span>
                  <input type="text" inputmode="decimal" value="${formatCompactBR(sd.stageCeiling)}"
                    onchange="updateStageMaxPoints(${i}, this.value)"
                    aria-label="Valor em pontos do ${fullPeriodName}"
                    class="w-11 px-1.5 py-0.5 rounded-md text-center text-[11px] font-semibold tabular-nums surface-card outline-none focus:ring-1 focus:ring-teal-500" />
                </label>
                ${sd.gradedCount > 0 && Math.abs(sd.gained - ev.nota) >= 0.05 ? `
                  <button type="button" onclick="applyItemsSumToStage(${i})" class="text-[11px] font-semibold text-teal-500 hover:underline">
                    Usar soma (${formatNumBR(sd.gained)})
                  </button>
                ` : ''}
                <button type="button" onclick="editSubjectFromDetail(${i})" class="text-[11px] font-medium text-muted hover:text-teal-500 transition" title="Editar nota ou recuperação do ${fullPeriodName}">Editar nota</button>
              </div>

              <button type="button" onclick="pasteForPeriod(${i})" class="rg-secondary grade-paste-btn">Colar avaliações do ${fullPeriodName}</button>


            <form onsubmit="addDetailAssessmentItem(event, ${i})" class="grade-add grid grid-cols-12 gap-1.5">
              <input name="title" type="text" required placeholder="+ Atividade, lista ou prova..."
                class="col-span-12 sm:col-span-5 px-2.5 py-1.5 rounded-lg text-[11px] surface-card outline-none focus:ring-1 focus:ring-teal-500" />
              <input name="max" type="text" inputmode="decimal" placeholder="Valor (pts)" title="Quanto vale essa avaliação"
                class="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg text-[11px] text-center surface-card outline-none focus:ring-1 focus:ring-teal-500" />
              <input name="nota" type="text" inputmode="decimal" placeholder="Nota (opc.)" title="Quanto você tirou (deixe vazio para -)"
                class="col-span-4 sm:col-span-3 px-2 py-1.5 rounded-lg text-[11px] text-center font-semibold surface-card outline-none focus:ring-1 focus:ring-teal-500" />
              <button type="submit" class="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">
                Adicionar
              </button>
            </form>
            </details>
          </div>
        `;
      }).join('');
      selectGradePeriod(initial);
    }

    function startEditDetailItem(stageIdx, itemId) {
      editingDetailItemKey = `${stageIdx}:${itemId}`;
      renderSubjectDetailModal();
    }

    function cancelEditDetailItem() {
      editingDetailItemKey = null;
      renderSubjectDetailModal();
    }

    function saveEditDetailItem(ev, stageIdx, itemId) {
      ev.preventDefault();
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj || !subj.stages[stageIdx] || !Array.isArray(subj.stages[stageIdx].items)) return;
      const item = subj.stages[stageIdx].items.find(x => x.id === itemId);
      if (!item) return;
      const form = ev.target;
      const title = form.elements.title?.value.trim();
      const max = parseNumOrNull(form.elements.max?.value);
      const nota = parseNumOrNull(form.elements.nota?.value);
      if (!title || (nota === null && max === null)) {
        showToast('Informe o nome e pelo menos o Valor ou a Nota da avaliação.', 'warn');
        return;
      }
      item.title = title;
      item.max = max;
      if (max !== null && (item.peso === null || item.peso === undefined)) item.peso = max;
      item.nota = nota;
      editingDetailItemKey = null;
      saveState();
      renderSubjectDetailModal();
      renderSuapTab();
    }

    function addDetailAssessmentItem(ev, stageIdx) {
      ev.preventDefault();
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj || !subj.stages[stageIdx]) return;
      const form = ev.target;
      const title = form.elements.title?.value.trim();
      const nota = parseNumOrNull(form.elements.nota?.value);
      const max = parseNumOrNull(form.elements.max?.value);
      if (!title || (nota === null && max === null)) {
        showToast('Informe o nome e o Valor (ou a Nota obtida) da avaliação.', 'warn');
        return;
      }
      if (!Array.isArray(subj.stages[stageIdx].items)) subj.stages[stageIdx].items = [];
      subj.stages[stageIdx].items.push({
        id: uid(),
        sigla: '',
        title,
        tipo: '',
        data: '',
        max,
        peso: max,
        nota
      });
      form.reset();
      saveState();
      renderSubjectDetailModal();
      renderSuapTab();
    }

    function deleteDetailAssessmentItem(stageIdx, itemId) {
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj || !subj.stages[stageIdx] || !Array.isArray(subj.stages[stageIdx].items)) return;
      subj.stages[stageIdx].items = subj.stages[stageIdx].items.filter(x => x.id !== itemId);
      if (editingDetailItemKey === `${stageIdx}:${itemId}`) editingDetailItemKey = null;
      saveState();
      renderSubjectDetailModal();
      renderSuapTab();
    }

    function applyItemsSumToStage(stageIdx) {
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj || !subj.stages[stageIdx]) return;
      const items = Array.isArray(subj.stages[stageIdx].items) ? subj.stages[stageIdx].items : [];
      const sum = Math.min(100, Math.max(0, Math.round(items.reduce((a, b) => a + (parseNumOrNull(b.nota) ?? 0), 0) * 100) / 100));
      subj.stages[stageIdx].nota = sum;
      saveState();
      renderAll();
      renderSubjectDetailModal();
      showToast(`Nota do ${getPeriodName(stageIdx)} atualizada para ${formatNumBR(sum)}.`, 'success');
    }

    function handleDetailClipboardPaste(ev) {
      const html = ev.clipboardData?.getData('text/html') || '';
      if (!html || !/<table\b/i.test(html)) return;
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const out = [];
        doc.querySelectorAll('h1,h2,h3,h4,h5,caption,strong,tr').forEach(el => {
          const tag = el.tagName.toLowerCase();
          if (tag === 'tr') {
            const cells = Array.from(el.querySelectorAll('th,td'))
              .map(c => c.textContent.replace(/\s+/g, ' ').trim());
            if (cells.some(Boolean)) out.push(cells.join('\t'));
          } else {
            const txt = el.textContent.replace(/\s+/g, ' ').trim();
            if (/(?:etapa|trimestre|bimestre)\s*[1-4]\b|\b[1-4][aoºª]?\s*(?:etapa|trimestre|bimestre)\b/i.test(normalizeText(txt))) {
              out.push(txt);
            }
          }
        });
        if (out.length) {
          ev.preventDefault();
          const area = document.getElementById('detail-paste-area');
          if (area) area.value = out.join('\n');
          previewGradesPaste();
        }
      } catch (_) {}
    }

    function parseSuapDetalharPaste(rawText, fixedStageIdx = null) {
      const lines = String(rawText || '').replace(/\r/g, '').split('\n').map(l => l.includes('\t') ? l : l.trim()).filter(l => l.trim());
      const byStage = { 0: [], 1: [], 2: [], 3: [] };
      let curStage = fixedStageIdx !== null ? fixedStageIdx : 0;
      let colMap = null;

      const isPendingToken = (str) => /^([-–—]+|s\/?n|n\/?a|nao\s*lancad[ao]|sem\s*nota|pendente|a\s*lancar|aguardando)?$/i.test(normalizeText(str));
      const isIgnoredRowTitle = (str) => /^(sigla|total|subtotal|media(\s+da\s+etapa)?|nota\s+da\s+etapa|soma\s*simples|forma\s*de\s*calculo|recuperacao|fechar)\b/i.test(normalizeText(str));

      const detectStageHeading = (normLine) => {
        if (normLine.length > 90) return null;
        const m = normLine.match(/(?:^|\b)(?:avaliacoes\s*(?:da|de|-|:)?\s*|notas\s*(?:da|de|-|:)?\s*)?(?:etapa|trimestre|bimestre)\s*([1-4])\b/)
          || normLine.match(/(?:^|\b)(?:avaliacoes\s*(?:da|de|-|:)?\s*|notas\s*(?:da|de|-|:)?\s*)?([1-4])[aoºª]?\s*(?:etapa|trimestre|bimestre)\b/);
        return m ? Number(m[1]) - 1 : null;
      };

      const splitRowCols = (line) => {
        if (line.includes('\t')) return line.split('\t').map(c => c.trim());
        const spaced = line.split(/\s{2,}/).map(c => c.trim()).filter(Boolean);
        return spaced.length >= 3 ? spaced : null;
      };

      const maybeRescaleStage = (arr) => {
        const sumMax = arr.reduce((a, x) => a + (x.max || 0), 0);
        const anyOver100 = arr.some(x => (x.max !== null && x.max > 100) || (x.nota !== null && x.nota > 100));
        if (anyOver100 || sumMax > 105) {
          const factor = (sumMax / 10 <= 105) ? 10 : 100;
          return arr.map(x => ({
            ...x,
            max: x.max !== null ? round2(x.max / factor) : null,
            peso: x.peso !== null && x.peso > 45 ? round2(x.peso / factor) : x.peso,
            nota: x.nota !== null ? round2(x.nota / factor) : null
          }));
        }
        return arr;
      };

      for (const line of lines) {
        const norm = normalizeText(line);
        const detectedStage = detectStageHeading(norm);
        if (detectedStage !== null && !line.trim().includes('\t') && !line.includes('/')) {
          if (fixedStageIdx === null) curStage = detectedStage;
          colMap = null;
          continue;
        }

        const cols = splitRowCols(line);
        if (cols) {
          const normCols = cols.map(normalizeText);

          // Detecta cabeçalho da tabela do SUAP ("Sigla | Tipo | Descrição | Peso/Valor | Nota Obtida")
          const looksHeader = normCols.some(c => /^(sigla|descricao|avaliacao|nota\s*obtida|nota|valor|nota\s*maxima|pontuacao|peso)(\b|\s*\()/.test(c))
            && !cols.some(c => /^\d{1,3}(?:[.,]\d{1,2})?$/.test(c));
          if (looksHeader) {
            colMap = {
              sigla: normCols.findIndex(c => /^sigla\b/.test(c)),
              tipo: normCols.findIndex(c => /^tipo\b/.test(c)),
              desc: normCols.findIndex(c => /^(descricao|avaliacao|nome|titulo|atividade)\b/.test(c)),
              data: normCols.findIndex(c => /^data\b/.test(c)),
              max: normCols.findIndex(c => /^(valor(\s*maximo|\s*\(|$)|nota\s*maxima|pontuacao(\s*maxima)?|pontos|maximo|max\b|peso(\s*\/\s*valor)?)/.test(c)),
              peso: normCols.findIndex(c => /^peso\b/.test(c)),
              nota: normCols.findIndex(c => /^(nota\s*obtida|nota(\s*\(|$)|obtido|valor\s*obtido)/.test(c))
            };
            continue;
          }

          if (cols.length >= 2 && normCols[0] !== 'sigla') {
            if (colMap && (colMap.nota >= 0 || colMap.max >= 0)) {
              const sigla = colMap.sigla >= 0 ? (cols[colMap.sigla] || '') : '';
              const tipo = colMap.tipo >= 0 ? (cols[colMap.tipo] || '') : '';
              const data = colMap.data >= 0 ? (cols[colMap.data] || '') : '';
              const desc = colMap.desc >= 0 ? (cols[colMap.desc] || '') : '';
              const notaRaw = colMap.nota >= 0 ? (cols[colMap.nota] ?? '') : '';
              const maxRaw = colMap.max >= 0 ? (cols[colMap.max] ?? '') : '';
              const pesoRaw = colMap.peso >= 0 ? (cols[colMap.peso] ?? '') : '';
              const nota = isPendingToken(notaRaw) ? null : parseNumOrNull(notaRaw);
              const max = parseNumOrNull(maxRaw) ?? parseNumOrNull(pesoRaw);
              const peso = parseNumOrNull(pesoRaw) ?? max;
              const title = desc || tipo || sigla || cols[0];
              if (title && !isIgnoredRowTitle(title) && (nota !== null || max !== null)) {
                byStage[curStage].push({
                  id: uid(),
                  sigla,
                  title,
                  tipo: tipo && tipo !== title ? tipo : '',
                  data,
                  max,
                  peso,
                  nota
                });
              }
              continue;
            }

            const nums = cols.map(c => (isPendingToken(c) ? null : parseNumOrNull(c)));
            const pendingFlags = cols.map(c => isPendingToken(c));
            let lastIdx = -1;
            for (let k = cols.length - 1; k >= 1; k--) {
              if (nums[k] !== null || pendingFlags[k]) { lastIdx = k; break; }
            }
            if (lastIdx >= 1) {
              const prevIsVal = lastIdx >= 2 && (nums[lastIdx - 1] !== null || pendingFlags[lastIdx - 1]);
              let nota = nums[lastIdx];
              let maxVal = prevIsVal ? nums[lastIdx - 1] : null;
              let titleEnd = prevIsVal ? lastIdx - 1 : lastIdx;

              // Formato real do SUAP IFMG: [Nome | Nota Obtida | Valor] (ex.: "Prova 1 | 3,0 | 12,0" ou "Recuperação | - | 30,0")
              if (prevIsVal) {
                const colA = nums[lastIdx - 1];
                const colB = nums[lastIdx];
                const pendA = pendingFlags[lastIdx - 1];
                const pendB = pendingFlags[lastIdx];
                if (pendA && colB !== null) {
                  nota = null;
                  maxVal = colB;
                } else if (pendB && colA !== null) {
                  nota = null;
                  maxVal = colA;
                } else if (colA !== null && colB !== null && colA <= colB) {
                  nota = colA;
                  maxVal = colB;
                } else {
                  nota = colB;
                  maxVal = colA;
                }
              }

              const sigla = cols.length >= 4 && cols[0].length <= 12 && titleEnd >= 2 ? cols[0] : '';
              const tipo = cols.length >= 5 && titleEnd >= 3 ? cols[1] : '';
              const descStart = sigla ? (tipo ? 2 : 1) : 0;
              const title = cols.slice(descStart, Math.max(descStart + 1, titleEnd)).join(' - ').trim() || cols[0];
              if (title && !isIgnoredRowTitle(title) && !(isRecoveryItemTitle(title) && nota === null) && (nota !== null || maxVal !== null)) {
                byStage[curStage].push({
                  id: uid(),
                  sigla,
                  title,
                  tipo,
                  data: '',
                  max: maxVal,
                  peso: maxVal,
                  nota
                });
              }
            }
          }
          continue;
        }

        if (/^(sigla|tipo|descricao|peso|nota\s*obtida|nota|professor|forma\s*de\s*calculo|media|soma\s*simples|fechar)\b/i.test(norm) && !/\d/.test(line)) {
          continue;
        }

        // Linha com barra: "Prova 1 10,0 / 15,0" ou "Trabalho - / 10,0" (pendente)
        const slashM = line.match(/^(.+?)\s+(\d{1,3}(?:[.,]\d{1,2})?|[-–—])\s*\/\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:pts?)?$/i);
        if (slashM) {
          const isPend = /^[-–—]$/.test(slashM[2]);
          const maxVal = parseNumOrNull(slashM[3]);
          const title = slashM[1].replace(/[-–—:|]+$/, '').trim();
          if (title && !isIgnoredRowTitle(title)) {
            byStage[curStage].push({
              id: uid(),
              sigla: '',
              title,
              tipo: '',
              data: '',
              max: maxVal,
              peso: maxVal,
              nota: isPend ? null : parseNumOrNull(slashM[2])
            });
          }
          continue;
        }

        // Linha "Prova 1: 11,5 de 15" ou "Prova 1 - 11,5 de 15 pts"
        const deM = line.match(/^(.+?)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s+de\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:pts?)?$/i);
        if (deM) {
          const maxVal = parseNumOrNull(deM[3]);
          const title = deM[1].replace(/[-–—:|]+$/, '').trim();
          if (title && !isIgnoredRowTitle(title)) {
            byStage[curStage].push({
              id: uid(),
              sigla: '',
              title,
              tipo: '',
              data: '',
              max: maxVal,
              peso: maxVal,
              nota: parseNumOrNull(deM[2])
            });
          }
          continue;
        }

        // Linha pendente com valor: "Trabalho - 10 pts (pendente)" ou "Prova 3 - valor 20"
        const pendM = line.match(/^(.+?)\s+(?:valor\s*:?\s*)?(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:pts?|pontos)?\s*(?:\(?\s*(?:pendente|a\s*lancar|em\s*jogo|sem\s*nota|nao\s*lancad[ao])\s*\)?)$/i)
          || line.match(/^(.+?)\s+valor\s*:?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:pts?|pontos)?$/i);
        if (pendM && /[A-Za-zÀ-ÿ]{2,}/.test(pendM[1])) {
          const maxVal = parseNumOrNull(pendM[2]);
          const title = pendM[1].replace(/[-–—:|]+$/, '').trim();
          if (title && !isIgnoredRowTitle(title)) {
            byStage[curStage].push({
              id: uid(),
              sigla: '',
              title,
              tipo: '',
              data: '',
              max: maxVal,
              peso: maxVal,
              nota: null
            });
          }
          continue;
        }

        const endNum = line.match(/^(.+?)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:pts?)?$/i);
        if (endNum && /[A-Za-zÀ-ÿ]{2,}/.test(endNum[1])) {
          const title = endNum[1].replace(/[-–—:|]+$/, '').trim();
          if (title && !isIgnoredRowTitle(title)) {
            byStage[curStage].push({
              id: uid(),
              sigla: '',
              title,
              tipo: '',
              data: '',
              max: null,
              peso: null,
              nota: parseNumOrNull(endNum[2])
            });
          }
        }
      }

      [0, 1, 2, 3].forEach(idx => {
        if (byStage[idx].length) byStage[idx] = maybeRescaleStage(byStage[idx]);
      });

      return byStage;
    }

    function previewGradesPaste() {
      const raw=document.getElementById('detail-paste-area').value;
      const mode=document.getElementById('detail-paste-stage').value;
      const box=document.getElementById('detail-paste-preview');
      box.hidden=false;
      if (!raw.trim()) {box.textContent='';return;}
      if(mode==='auto' && !/(?:etapa|trimestre|bimestre)\s*[1-4]|[1-4][aoºª]?\s*(?:etapa|trimestre|bimestre)/i.test(normalizeText(raw))){
        box.textContent='Selecione o trimestre ou bimestre acima.';return;
      }
      const parsed=parseSuapDetalharPaste(raw,mode==='auto'?null:Number(mode));
      box.innerHTML=Object.entries(parsed).filter(([,items])=>items.length).map(([i,items])=>{
        const data=items.map(item=>({item,dist:analyzeItemDistribution(item)}));
        const rows=data.map(({item,dist})=>gradeCells(item.title,dist.notaVal,dist.maxVal,state.config.meta)).join('');
        return '<h4 class="font-semibold py-2">Prévia sem salvar · '+items.length+(items.length===1?' atividade':' atividades')+' · '+getPeriodName(+i,state.config.stages)+'</h4>'+gradeTable(data,state.config.meta,rows);
      }).join('') || 'Nenhuma avaliação identificada. Inclua o cabeçalho da tabela.';
    }

    function importPastedSubjectDetail() {
      const subj = state.subjects.find(s => s.id === currentDetailSubjectId);
      if (!subj) return;
      const area = document.getElementById('detail-paste-area');
      const mode = document.getElementById('detail-paste-stage')?.value || 'auto';
      const raw = area?.value || '';
      if (!raw.trim()) {
        showToast('Cole a tabela ou lista da janela Detalhar do SUAP primeiro.', 'warn');
        return;
      }
      const fixed = mode === 'auto' ? null : Number(mode);
      const periods = state.config.stages === 4 ? 4 : 3;
      if (fixed === null && !/(?:etapa|trimestre|bimestre)\s*[1-4]|[1-4][aoºª]?\s*(?:etapa|trimestre|bimestre)/i.test(normalizeText(raw))) {
        showToast('Escolha a etapa da tabela antes de importar.', 'warn');
        document.getElementById('detail-paste-stage').focus();
        return;
      }
      const parsed = parseSuapDetalharPaste(raw, fixed);
      if (periods === 3 && parsed[3].length) return showToast('Confira a etapa. O boletim está configurado para três trimestres.', 'warn');
      const changed = Object.keys(parsed).filter(i => parsed[i].length && subj.stages[i]?.items?.length);
      if (changed.length && !confirm('Substituir as avaliações de ' + changed.map(i => getPeriodName(Number(i), periods)).join(', ') + ' em ' + subj.name + '?')) return;
      let count = 0;
      [0, 1, 2, 3].forEach(idx => {
        if (parsed[idx] && parsed[idx].length) {
          subj.stages[idx].items = parsed[idx];
          count += parsed[idx].length;
        }
      });
      if (!count) {
        showToast('Não reconheci avaliações nesse texto. Você também pode adicionar direto nos campos + Add acima.', 'warn');
        return;
      }
      if (area) area.value = '';
      gradeDrafts.delete(subj.id);
      expandedSuapStageBySubj[subj.id]=[0,1,2,3].find(i=>parsed[i]?.length) ?? 0;
      document.getElementById('detail-paste-details').open = false;
      document.getElementById('detail-paste-preview').textContent='';
      document.getElementById('detail-feedback').textContent = count + ' avaliação(ões) importada(s).';
      saveState();
      renderSubjectDetailModal();
      renderSuapTab();
      showToast(`${count} avaliação(ões) importada(s) na distribuição de ${subj.name}.`, 'success');
    }

    function extractItemsFromSuapPayload(rawItems, scaleFactor = 1) {
      if (!Array.isArray(rawItems)) return [];
      const prelim = rawItems.map(raw => {
        if (!raw || typeof raw !== 'object') return null;
        // Algumas versões da API do SUAP aninham metadados em `avaliacao` ou `configuracao_avaliacao`
        const nested = (raw.avaliacao && typeof raw.avaliacao === 'object')
          ? raw.avaliacao
          : ((raw.configuracao_avaliacao && typeof raw.configuracao_avaliacao === 'object') ? raw.configuracao_avaliacao : {});
        const a = Object.assign({}, nested, raw);

        const rawNota = a.nota ?? a.nota_obtida ?? a.nota_atribuida ?? a.valor_obtido ?? a.valor_nota ?? a.pontuacao ?? a.nota_lancada;
        const nota = (rawNota === null || rawNota === undefined || /^[-–—\s]*$/.test(String(rawNota))) ? null : parseNumOrNull(rawNota);
        let max = parseNumOrNull(a.nota_maxima ?? a.valor_maximo ?? a.pontuacao_maxima ?? a.valor_distribuido ?? a.pontos ?? a.valor ?? a.valor_avaliacao);
        const peso = parseNumOrNull(a.peso);
        // No SUAP IFMG ("Soma Simples"), o valor distribuído da avaliação costuma vir em `peso`
        if (max === null && peso !== null && peso > 0) max = peso;

        const sigla = String(a.sigla || '').trim();
        const title = String(a.descricao || a.nome || a.titulo || a.tipo || sigla || 'Avaliação').trim();
        const tipo = String(a.tipo || a.forma_calculo || '').trim();
        const data = String(a.data || a.data_avaliacao || '').trim();
        return { id: uid(), sigla, title, tipo: tipo !== title ? tipo : '', data, max, peso, nota };
      }).filter(Boolean);

      if (!prelim.length) return [];

      // Auto-detecta escala ×10 / ×100 quando os valores ou a soma excedem 105 pts
      const sumMax = prelim.reduce((acc, x) => acc + (x.max || 0), 0);
      const anyOver100 = prelim.some(x => (x.nota !== null && x.nota > 100) || (x.max !== null && x.max > 100));
      let factor = scaleFactor > 1 ? scaleFactor : 1;
      if (factor === 1 && (anyOver100 || sumMax > 105)) {
        factor = (sumMax / 10 <= 105) ? 10 : 100;
      }

      if (factor <= 1) return prelim;
      return prelim.map(x => ({
        ...x,
        nota: x.nota !== null ? round2(x.nota / factor) : null,
        max: x.max !== null ? round2(x.max / factor) : null,
        peso: x.peso !== null && x.peso > 45 ? round2(x.peso / factor) : x.peso
      }));
    }

    function extractStagesFromSuapDetailPayload(detail, fallbackScaleFactor = 1) {
      const byStage = { 0: [], 1: [], 2: [], 3: [] };
      const stageMaxByIdx = { 0: null, 1: null, 2: null, 3: null };
      if (!detail || typeof detail !== 'object') return byStage;

      const root = (detail.diario && typeof detail.diario === 'object')
        ? Object.assign({}, detail, detail.diario)
        : ((detail.boletim && typeof detail.boletim === 'object') ? Object.assign({}, detail, detail.boletim) : detail);

      const getStageList = (et) => et?.avaliacoes || et?.avalicoes || et?.notas_avaliacoes || et?.configuracoes_avaliacoes || et?.configuracao_avaliacoes || et?.itens_avaliacao || et?.itens || et?.provas || et?.notas;

      const etapasSource = root.etapas || root.notas_etapas || root.detalhes || (Array.isArray(root) && root.some(row => Array.isArray(getStageList(row))) ? root : null);
      if (Array.isArray(etapasSource)) {
        etapasSource.forEach((et, idx) => {
          const stIdx = (Number(et?.etapa || et?.numero || et?.ordem) || (idx + 1)) - 1;
          if (stIdx < 0 || stIdx >= 4) return;
          const stMax = parseNumOrNull(et?.pontuacao_maxima ?? et?.nota_maxima ?? et?.valor_maximo ?? et?.valor);
          if (stMax !== null && stMax > 0 && stMax <= 100) stageMaxByIdx[stIdx] = round2(stMax);
          const rawList = getStageList(et);
          if (Array.isArray(rawList) && rawList.length) {
            const items = extractItemsFromSuapPayload(rawList, fallbackScaleFactor);
            if (items.length) byStage[stIdx] = items;
          }
        });
      } else if (etapasSource && typeof etapasSource === 'object') {
        Object.entries(etapasSource).forEach(([k, et]) => {
          const numMatch = String(k).match(/([1-4])/);
          const stIdx = numMatch ? Number(numMatch[1]) - 1 : -1;
          if (stIdx < 0 || stIdx >= 4) return;
          const rawList = Array.isArray(et) ? et : getStageList(et);
          if (Array.isArray(rawList) && rawList.length) {
            const items = extractItemsFromSuapPayload(rawList, fallbackScaleFactor);
            if (items.length) byStage[stIdx] = items;
          }
        });
      }

      const flatList = Array.isArray(root) ? root.filter(row => row && typeof row === "object" && (row.etapa || row.numero_etapa || row.trimestre || row.bimestre)) : root.avaliacoes || root.notas_avaliacoes || root.configuracoes_avaliacoes || root.configuracao_avaliacoes || root.itens_avaliacao || root.notas || (Array.isArray(root.results) ? root.results : null);
      if (Array.isArray(flatList) && flatList.length && !Object.values(byStage).some(a => a.length)) {
        const grouped = { 0: [], 1: [], 2: [], 3: [] };
        flatList.forEach(av => {
          const stIdx = Math.min(3, Math.max(0, (Number(av?.etapa || av?.numero_etapa || av?.bimestre || av?.trimestre || av?.etapa_id) || 1) - 1));
          grouped[stIdx].push(av);
        });
        [0, 1, 2, 3].forEach(i => {
          if (grouped[i].length) byStage[i] = extractItemsFromSuapPayload(grouped[i], fallbackScaleFactor);
        });
      }

      // Algumas versões do SUAP expõem etapa_1..etapa_4 ou nota_etapa_1..4 com sub-lista de avaliações
      for (let i = 0; i < 4; i++) {
        if (byStage[i].length) continue;
        const cand = root[`etapa_${i + 1}`] || root[`nota_etapa_${i + 1}`];
        const rawList = Array.isArray(cand) ? cand : getStageList(cand);
        if (Array.isArray(rawList) && rawList.length) {
          byStage[i] = extractItemsFromSuapPayload(rawList, fallbackScaleFactor);
        }
      }

      byStage.stageMaxByIdx = stageMaxByIdx;
      return byStage;
    }

    let suapBoletimLookupCache = { fetchedAt: 0, rows: [] };

    async function resolveSuapCodigoDiarioIfMissing(subj) {
      if (subj.meta?.codigoDiario) return subj.meta.codigoDiario;
      if (!getSessionToken('suap')) return '';
      try {
        if (!suapBoletimLookupCache.rows.length || Date.now() - suapBoletimLookupCache.fetchedAt > 5 * 60 * 1000) {
          const per = await suapApi('/api/v2/minhas-informacoes/meus-periodos-letivos/').catch(() => null);
          let periods = per && !per.__notFound ? (Array.isArray(per) ? per : (per.results || [])) : [];
          periods = periods
            .map(p => ({ ano: Number(p.ano_letivo), per: Number(p.periodo_letivo) }))
            .filter(p => p.ano && p.per)
            .sort((a, b) => b.ano - a.ano || b.per - a.per);
          if (!periods.length) periods = [{ ano: new Date().getFullYear(), per: 1 }];
          for (const p of periods.slice(0, 2)) {
            const data = await suapApi(`/api/v2/minhas-informacoes/boletim/${p.ano}/${p.per}/`).catch(() => null);
            const arr = Array.isArray(data) ? data : (data && data.results) || null;
            if (arr && arr.length) {
              suapBoletimLookupCache = { fetchedAt: Date.now(), rows: arr };
              break;
            }
          }
        }
        const targetNorm = normalizeText(subj.name);
        const hit = suapBoletimLookupCache.rows.find(r => {
          const nm = normalizeText(cleanIfmgDisciplineName(r.disciplina || r.nome || ''));
          return nm && (nm === targetNorm || nm.includes(targetNorm) || targetNorm.includes(nm));
        });
        const code = hit ? String(hit.codigo_diario || hit.diario || hit.id || '').trim() : '';
        if (code) {
          if (!subj.meta) subj.meta = {};
          subj.meta.codigoDiario = code;
          saveState();
        }
        return code;
      } catch (_) {
        return '';
      }
    }

    async function syncSubjectDetailFromSuap(subjectId, manual = false) {
      const subj = state.subjects.find(s => s.id === subjectId);
      if (!subj) return { importedItems: 0, ok: false };
      if (!getSessionToken('suap')) {
        if (manual) {
          closeModal('modal-detail');
          openConnectModal('suap');
        }
        return { importedItems: 0, ok: false };
      }

      const btn = document.getElementById('detail-sync-suap-btn');
      if (btn && manual) { btn.disabled = true; btn.textContent = 'Buscando...'; }
      try {
        const diario = await resolveSuapCodigoDiarioIfMissing(subj);
        if (!diario) {
          if (manual) showToast('Não encontrei o código do diário dessa matéria no SUAP. Sincronize o boletim primeiro.', 'info');
          return { importedItems: 0, ok: false };
        }

        let detail = null;
        let extractedStages = { 0: [], 1: [], 2: [], 3: [] };
        const encoded = encodeURIComponent(diario);
        const routes = [
          `/api/v2/minhas-informacoes/turma-virtual/${encoded}/`,
          `/api/v2/minhas-informacoes/turma-virtual/${encoded}/avaliacoes/`,
          `/api/v2/minhas-informacoes/turma-virtual/${encoded}/notas/`,
          `/api/v2/meu-diario/turmas-virtuais/${encoded}/`,
          `/api/v2/minhas-informacoes/detalhar-notas/${encoded}/`,
          `/api/v2/edu/meu-diario/${encoded}/`,
          `/api/v2/edu/boletim-detalhado/${encoded}/`
        ];
        for (const route of routes) {
          const resp = await suapApi(route).catch(() => null);
          if (resp && !resp.__notFound && typeof resp === 'object') {
            if (!detail) detail = resp;
            const candStages = extractStagesFromSuapDetailPayload(resp);
            const candCount = [0, 1, 2, 3].reduce((acc, idx) => acc + candStages[idx].length, 0);
            if (candCount > 0) {
              detail = Object.assign({}, detail, resp);
              extractedStages = candStages;
              break;
            }
          }
        }

        const existing = [0,1,2,3].filter(i => extractedStages[i].length && subj.stages[i]?.items?.length);
        if (manual && existing.length && !confirm('Substituir avaliações de ' + subj.name + ' nas etapas ' + existing.map(i => i+1).join(', ') + ' pelos dados do SUAP?')) return { importedItems: 0, ok: false };
        if (!subj.meta) subj.meta = {};
        subj.meta.detailSyncedAt = new Date().toISOString();

        let importedItems = 0;
        if (detail) {
          if (Array.isArray(detail.professores) && detail.professores.length) {
            subj.meta.professores = detail.professores
              .map(p => (typeof p === 'string' ? p : (p.nome || p.matricula || '')))
              .filter(Boolean)
              .join(', ')
              .slice(0, 180);
          }
          if (detail.horarios_de_aula || detail.horario_de_aula) {
            const hRaw = detail.horarios_de_aula || detail.horario_de_aula;
            subj.meta.horarios = (typeof hRaw === 'string' ? hRaw : JSON.stringify(hRaw)).slice(0, 1200);
          }
          [0, 1, 2, 3].forEach(i => {
            if (!subj.stages[i] || (!manual && subj.stages[i].items?.length)) return;
            if (extractedStages.stageMaxByIdx && extractedStages.stageMaxByIdx[i]) {
              subj.stages[i].maxPoints = extractedStages.stageMaxByIdx[i];
            }
            if (extractedStages[i] && extractedStages[i].length) {
              subj.stages[i].items = extractedStages[i];
              importedItems += extractedStages[i].length;
            }
          });
        }

        saveState();
        if (currentDetailSubjectId === subj.id) renderSubjectDetailModal();
        renderSuapTab();
        if (manual) {
          if (currentDetailSubjectId===subj.id) {
            document.getElementById('detail-feedback').textContent = importedItems ? importedItems+' avaliações recebidas.' : detail ? 'O SUAP respondeu sem a lista de avaliações. Cole a tabela acima.' : 'O diário não respondeu. Tente novamente mais tarde.';
            if(!importedItems) focusDetailPasteBox();
          }
          if (importedItems > 0) {
            showToast(`${importedItems} atividade(s) sincronizada(s) para ${subj.name}.`, 'success');
          } else {
            showToast(detail ? 'O SUAP não retornou avaliações. Cole a tabela de distribuição.' : 'Não foi possível consultar as avaliações. Cole a tabela do SUAP.', 'info');
          }
        }
        return { importedItems, ok: Boolean(detail) };
      } finally {
        if (btn && manual) { btn.disabled = false; btn.textContent = 'Puxar do SUAP'; }
      }
    }

    async function syncAllSubjectDetailsFromSuap(opts = {}) {
      if (!getSessionToken('suap')) {
        if (!opts.silent) openConnectModal('suap');
        return;
      }
      const targets = state.subjects.slice();
      if (!targets.length) {
        if (!opts.silent) showToast('Sincronize o boletim pelo login do SUAP primeiro.', 'info');
        return;
      }
      const btn = document.getElementById('suap-sync-all-dist-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Buscando atividades...'; }
      let totalItems = 0;
      let subjectsWithItems = 0;
      try {
        for (const subj of targets) {
          const res = await syncSubjectDetailFromSuap(subj.id, false);
          if (res && res.importedItems > 0) {
            totalItems += res.importedItems;
            subjectsWithItems++;
          }
        }
        if (!opts.silent) {
          if (totalItems > 0) {
            showToast(`${totalItems} atividade(s) carregada(s) em ${subjectsWithItems} matéria(s).`, 'success');
          } else {
            showToast('Boletim atualizado com as notas fechadas do SUAP.', 'info');
          }
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Atualizar do SUAP'; }
      }
    }

    function syncCurrentSubjectDetailFromSuap(manual = true) {
      if (currentDetailSubjectId) syncSubjectDetailFromSuap(currentDetailSubjectId, manual).catch(() => showToast('Erro ao consultar o SUAP. Cole a tabela de distribuição.', 'warn'));
    }

    /* =========================================================================
       7. IMPORTADOR CALIBRADO PARA O BOLETIM REAL DO SUAP IFMG (PDF + TEXTO)
          Suporta:
          - Colunas reais SUAP IFMG: Diário | Disciplina | C.H. | T. Aulas | T. Faltas | % Freq. | Situação | N1E | R1E | NF1 | F1 | N2E | R2P | NF2 | F2 | N3 | F3 | MD | NAF(N,F) | MFD
          - Descarta automaticamente NF1, NF2, NF3, MD, NAF e MFD (zero soma duplicada!)
          - Define Rec = 0 sempre que a célula de recuperação estiver em branco ou '-'
          - Lê páginas múltiplas (Pág. 1 de 2, Pág. 2 de 2...) e junta nomes em 2 linhas
       ========================================================================= */
    const impState = {
      rawText: '',
      applyMode: 'replace',
      detectedInfo: '',
      ignoredLinesCount: 0,
      previewRows: [],
      suggestedAbsencePct: null,
      absenceHint: '',
      applyAbsencePct: true
    };

    const SITUACAO_RX = /^(cursando|aprovad[oa](?:\s+por\s+[\w\s]+|\s+no\s+conselho)?|reprovad[oa](?:\s+por\s+[\w\s]+)?|prova\s+final|em\s+exame(?:\s+final)?|exame\s+final|em\s+recuperacao|recuperacao|matriculad[oa]|dispensad[oa]|trancad[oa]|cancelad[oa]|transferid[oa])$/i;
    const NOISE_LINE_RX = /^(instituto federal|campus\s|rua\s|cnpj|boletim de notas|aluno\(a\)|curso:|coef\.\s*rendimento|chave de acesso|turma:|n1e,\s*n2e|f1,\s*f2|r1e,\s*r2|md:|naf:|mfd:|betim\s*\(|este documento foi emitido|em seguida digite|pagina\s+\d+\s+de\s+\d+|total\b)/i;

    function isShortHeaderToken(str) {
      const s = normalizeText(str).replace(/[ªº]/g, '');
      return /^(n1e|r1e|r1p|nf1|f1|n2e|r2e|r2p|nf2|f2|n3e|n3|r3e|r3p|nf3|f3|n4e|n4|r4e|r4p|nf4|f4|n1|n2|r1|r2|r3|n|f|r|rec|rp|rc|md|naf|mfd|mfd\/conceito|conceito)$/.test(s);
    }

    function isValueLikeToken(str) {
      const s = String(str || '').trim();
      return /^[-–—]+$/.test(s) || /^\d{1,4}(?:[.,]\d{1,2})?%?$/.test(s);
    }

    function isPlainInt(str) {
      return /^\d{1,4}$/.test(String(str || '').trim());
    }

    function isCommaGrade(str) {
      return /^\d{1,3},\d{1,2}$/.test(String(str || '').trim());
    }

    function cleanIfmgDisciplineName(raw) {
      return String(raw || '')
        .replace(/^\d{3,8}\s+/, '')
        .replace(/^[A-Z0-9]{2,16}[\.\-]\d{1,6}\s*[-–—]\s*/i, '')
        .replace(/\b(prof\.?|professor[a]?|docente)\s*:?\s*[A-Za-zÀ-ÿ\s.]+$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function openImportModal() {
      const inp = document.getElementById('imp-pdf-file');
      if (inp) inp.value = '';
      document.getElementById('imp-pdf-status').textContent = 'Ex.: boletim_individual.pdf';
      openModal('modal-import');
    }

    function handleBoletimPdfDrop(ev) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('dropzone-active');
      const file = ev.dataTransfer?.files?.[0];
      if (file) processBoletimPdfFile(file, false);
    }

    async function handleBoletimPdfUpload(ev) {
      const input = ev.target;
      const file = input.files?.[0];
      try {
        if (file) await processBoletimPdfFile(file, false);
      } finally {
        input.value = '';
      }
    }

    async function handleQuickBoletimPdfUpload(ev) {
      const input = ev.target;
      const file = input.files?.[0];
      try {
        if (file) await processBoletimPdfFile(file, true);
      } finally {
        input.value = '';
      }
    }

    /* ----- Motor 1: Leitor Nativo de Fluxos PDF (100% Offline, funciona em file:// sem Web Worker) ----- */
    const WINANSI_MAP_80_9F = {
      0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E, 0x85: 0x2026,
      0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02C6, 0x89: 0x2030, 0x8A: 0x0160,
      0x8B: 0x2039, 0x8C: 0x0152, 0x8E: 0x017D, 0x91: 0x2018, 0x92: 0x2019,
      0x93: 0x201C, 0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
      0x98: 0x02DC, 0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A, 0x9C: 0x0153,
      0x9E: 0x017E, 0x9F: 0x0178
    };

    function winAnsiCodeToChar(code) {
      const b = code & 0xFF;
      if (b >= 0x80 && b <= 0x9F && WINANSI_MAP_80_9F[b]) {
        return String.fromCharCode(WINANSI_MAP_80_9F[b]);
      }
      return String.fromCharCode(b);
    }

    function uint8ToBinaryString(uint8) {
      const parts = [];
      const chunk = 0x8000;
      for (let i = 0; i < uint8.length; i += chunk) {
        parts.push(String.fromCharCode.apply(null, uint8.subarray(i, i + chunk)));
      }
      return parts.join('');
    }

    function decodePdfLiteralStr(s) {
      let out = '';
      let i = 0;
      while (i < s.length) {
        const ch = s.charCodeAt(i);
        if (ch === 92 /* '\\' */ && i + 1 < s.length) {
          const nx = s[i + 1];
          if (nx >= '0' && nx <= '7') {
            let oct = nx;
            i += 2;
            if (i < s.length && s[i] >= '0' && s[i] <= '7') { oct += s[i]; i++; }
            if (i < s.length && s[i] >= '0' && s[i] <= '7') { oct += s[i]; i++; }
            out += winAnsiCodeToChar(parseInt(oct, 8));
            continue;
          }
          if (nx === '\r' || nx === '\n') {
            i += (nx === '\r' && s[i + 2] === '\n') ? 3 : 2;
            continue;
          }
          if (nx === 'n') out += '\n';
          else if (nx === 'r') out += '\r';
          else if (nx === 't') out += '\t';
          else if (nx === '(' || nx === ')' || nx === '\\') out += nx;
          else out += winAnsiCodeToChar(nx.charCodeAt(0));
          i += 2;
          continue;
        }
        out += winAnsiCodeToChar(ch);
        i++;
      }
      return out;
    }

    function parsePdfTjInner(inner) {
      let out = '';
      const rx = /\((?:\\.|[^\\)])*\)|-?\d+(?:\.\d+)?/g;
      let m;
      while ((m = rx.exec(inner)) !== null) {
        const tok = m[0];
        if (tok[0] === '(') {
          out += decodePdfLiteralStr(tok.slice(1, -1));
        } else {
          const kern = Number(tok);
          // No PDF do SUAP (Cairo), saltos entre colunas têm kerning <= -600 (ex.: -1208, -1553, -4412)
          if (kern <= -600) out += ' ';
        }
      }
      return out;
    }

    async function tryDecompressBytes(slice, format) {
      if (typeof DecompressionStream === 'undefined' || !slice || slice.byteLength < 2) return null;
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      writer.write(slice).catch(() => {});
      writer.close().catch(() => {});
      const reader = ds.readable.getReader();
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value && value.byteLength) {
            chunks.push(value);
            total += value.byteLength;
          }
        }
      } catch (e) {
        // Preserva todos os bytes já descomprimidos mesmo se houver quebra de linha residual no fim do stream
      }
      if (!total) return null;
      const out = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        out.set(c, off);
        off += c.byteLength;
      }
      return out;
    }

    async function extractPdfViaNativeStreams(uint8) {
      if (typeof DecompressionStream === 'undefined') return null;
      const bin = uint8ToBinaryString(uint8);
      const streamRx = /stream(?:\r\n|\n|\r)/g;
      const allLines = [];
      let pageStreamsCount = 0;
      let sm;

      while ((sm = streamRx.exec(bin)) !== null) {
        let dictLookback = bin.slice(Math.max(0, sm.index - 320), sm.index);
        const lastEndObj = dictLookback.lastIndexOf('endobj');
        if (lastEndObj !== -1) dictLookback = dictLookback.slice(lastEndObj + 6);
        if (/\/Subtype\s*\/Image/i.test(dictLookback) || /\/Length1\b/i.test(dictLookback) || /\/DCTDecode/i.test(dictLookback)) {
          continue;
        }
        const dataStart = sm.index + sm[0].length;
        const endIdx = bin.indexOf('endstream', dataStart);
        if (endIdx === -1) break;

        let dataEnd = endIdx;
        if (bin[dataEnd - 1] === '\n') dataEnd--;
        if (bin[dataEnd - 1] === '\r') dataEnd--;
        if (dataEnd - dataStart < 6) continue;

        const rawSlice = uint8.subarray(dataStart, dataEnd);
        let contentStr = '';

        if (/\/FlateDecode/i.test(dictLookback)) {
          let dec = await tryDecompressBytes(rawSlice, 'deflate');
          if (!dec && rawSlice.byteLength > 4) {
            dec = await tryDecompressBytes(rawSlice.subarray(2), 'deflate-raw');
          }
          if (!dec) continue;
          contentStr = uint8ToBinaryString(dec);
        } else {
          contentStr = bin.slice(dataStart, dataEnd);
        }

        if (!/\bBT\b/.test(contentStr)) continue;
        pageStreamsCount++;

        const btRx = /BT([\s\S]*?)ET/g;
        let bm;
        while ((bm = btRx.exec(contentStr)) !== null) {
          const bt = bm[1];
          let curLine = '';
          const opRx = /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]|\[([\s\S]*?)\]\s*TJ|(\((?:\\.|[^\\)])*\))\s*Tj/g;
          let op;
          while ((op = opRx.exec(bt)) !== null) {
            if (op[1] !== undefined) {
              const trimmed = curLine.replace(/\s+/g, ' ').trim();
              if (trimmed) allLines.push(trimmed);
              curLine = '';
            } else if (op[7] !== undefined) {
              const dx = Number(op[7]);
              const dy = Number(op[8]);
              const trimmed = curLine.replace(/\s+/g, ' ').trim();
              // Mantém nomes de disciplinas de 2 linhas juntos na mesma linha lógica
              const inIncompleteDataRow = /^\d{4,7}\b/.test(trimmed) &&
                !/\b(Cursando|Aprovad|Reprovad|Matriculad|Prova\s+Final)\b/i.test(trimmed);
              let startNewLine = false;
              if (inIncompleteDataRow) {
                if (dx < -20 && Math.abs(dy) >= 1.2) startNewLine = true;
              } else {
                if (dy !== 0 && (Math.abs(dy) >= 0.85 || dx < -10)) startNewLine = true;
              }
              if (startNewLine) {
                if (trimmed) allLines.push(trimmed);
                curLine = '';
              } else if (curLine.length > 0 && !curLine.endsWith(' ')) {
                curLine += ' ';
              }
            } else if (op[9] !== undefined) {
              curLine += parsePdfTjInner(op[9]);
            } else if (op[10] !== undefined) {
              curLine += decodePdfLiteralStr(op[10].slice(1, -1));
            }
          }
          const finalTrim = curLine.replace(/\s+/g, ' ').trim();
          if (finalTrim) allLines.push(finalTrim);
        }
      }

      if (!allLines.length) return null;
      const formattedLines = allLines.map(l =>
        (/Frequ[êe]ncia\s*:/i.test(l) || /Aluno\(a\)\s*:/i.test(l) || /Curso\s*:/i.test(l))
          ? `#META: ${l}`
          : l
      );
      return { numPages: Math.max(1, pageStreamsCount), text: formattedLines.join('\n') };
    }

    /* ----- Motor 2: PDF.js com workerSrc configurado (Fallback universal) ----- */
    async function extractPdfViaPdfJs(uint8) {
      if (typeof pdfjsLib === 'undefined') {
        throw new Error('Leitor PDF indisponível. Verifique sua conexão ou cole o texto do boletim.');
      }
      // Define workerSrc obrigatoriamente antes do getDocument (evita erro "No GlobalWorkerOptions.workerSrc specified" no PDF.js 3.x)
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }

      let pdf;
      try {
        pdf = await pdfjsLib.getDocument({
          data: uint8.slice(0),
          isEvalSupported: false
        }).promise;
      } catch (workerErr) {
        pdf = await pdfjsLib.getDocument({
          data: uint8.slice(0),
          disableWorker: true,
          isEvalSupported: false
        }).promise;
      }

      const outLines = [];

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const items = content.items
          .filter(it => it.str && it.str.trim() !== '')
          .map(it => ({
            str: it.str.trim(),
            x: it.transform[4],
            y: it.transform[5]
          }));

        if (!items.length) continue;

        items.sort((a, b) => b.y - a.y || a.x - b.x);
        const yRows = [];
        for (const it of items) {
          let r = yRows.find(row => Math.abs(row.y - it.y) <= 3.2);
          if (!r) {
            r = { y: it.y, items: [] };
            yRows.push(r);
          }
          r.items.push(it);
        }
        yRows.sort((a, b) => b.y - a.y);

        const rowInfos = yRows.map(r => {
          r.items.sort((a, b) => a.x - b.x);
          const text = r.items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
          const minX = Math.min(...r.items.map(i => i.x));
          const maxX = Math.max(...r.items.map(i => i.x));
          return { y: r.y, text, minX, maxX, topFrags: [], botFrags: [], isData: false, isFrag: false };
        });

        // Identifica linhas principais de disciplina e anexa fragmentos de nomes de 2 linhas pela coordenada Y
        for (const ri of rowInfos) {
          const norm = normalizeText(ri.text);
          if (NOISE_LINE_RX.test(norm)) continue;
          if (/\d{1,3}(?:[.,]\d{1,2})?%/.test(ri.text) && /\b(cursando|aprovad|reprovad|matriculad|prova\s+final)\b/i.test(norm)) {
            ri.isData = true;
          } else if (
            ri.minX >= 45 &&
            ri.maxX <= 275 &&
            /[A-Za-zÀ-ÿ0-9]{2,}/.test(ri.text) &&
            !/\bdisciplina\b/i.test(norm) &&
            !/^(diario|c\.\s*h\.?|aula|t\.\s*de|aulas|t\.|faltas|%|freq\.?|situacao|conceito)$/i.test(norm)
          ) {
            ri.isFrag = true;
          }
        }

        const dataRows = rowInfos.filter(r => r.isData);
        for (const frag of rowInfos.filter(r => r.isFrag)) {
          let best = null;
          let bestDist = Infinity;
          for (const dr of dataRows) {
            const d = Math.abs(frag.y - dr.y);
            if (d <= 13 && d < bestDist) {
              bestDist = d;
              best = dr;
            }
          }
          if (best) {
            if (frag.y > best.y) best.topFrags.push(frag);
            else best.botFrags.push(frag);
            frag.attached = true;
          }
        }

        for (const ri of rowInfos) {
          if (ri.attached) continue;
          if (p === 1 && (/Frequ[êe]ncia\s*:/i.test(ri.text) || /Aluno\(a\)\s*:/i.test(ri.text) || /Curso\s*:/i.test(ri.text))) {
            outLines.push('#META: ' + ri.text);
            continue;
          }
          if (ri.isData && (ri.topFrags.length || ri.botFrags.length)) {
            ri.topFrags.sort((a, b) => b.y - a.y);
            ri.botFrags.sort((a, b) => b.y - a.y);
            const topTxt = ri.topFrags.map(f => f.text).join(' ');
            const botTxt = ri.botFrags.map(f => f.text).join(' ');
            // Insere os fragmentos de nome logo após o código do Diário e antes da Carga Horária
            const merged = ri.text.replace(
              /^(\d{4,7}\s*)?(.*?)\s*(\d{2,3}(?:[.,]\d{2})?\s+\d{1,3}\s+\d{1,3}\s+\d{1,3}(?:[.,]\d{1,2})?%\s+)/,
              (_, diario = '', midName = '', rest = '') => {
                const fullName = [topTxt, midName.trim(), botTxt].filter(Boolean).join(' ');
                return `${diario}${fullName} ${rest}`;
              }
            );
            outLines.push(merged.replace(/\s+/g, ' ').trim());
          } else {
            outLines.push(ri.text);
          }
        }
      }

      return { numPages: pdf.numPages, text: outLines.join('\n') };
    }

    /**
     * Lê o PDF do SUAP combinando Motor Nativo (instantâneo e sem bloqueio em file://) + Fallback PDF.js
     */
    async function extractSuapPdfStructured(file) {
      const buffer = await file.arrayBuffer();
      const uint8 = new Uint8Array(buffer);

      // 1. Tenta o motor nativo de descompressão de fluxos PDF (funciona offline e em file://)
      try {
        const nativeRes = await extractPdfViaNativeStreams(uint8);
        if (nativeRes && nativeRes.text) {
          const testLines = nativeRes.text.split('\n');
          const hasValidRows = testLines.some(l => !l.startsWith('#META:') && parsePlainTextIfmgRow(l) !== null);
          if (hasValidRows) {
            return nativeRes;
          }
        }
      } catch (e) { /* prossegue para PDF.js */ }

      // 2. Fallback automático via PDF.js
      return await extractPdfViaPdfJs(uint8);
    }

    async function processBoletimPdfFile(file, forceDirectApply = false) {
      const statusEl = document.getElementById('imp-pdf-status');
      if (statusEl) statusEl.textContent = `Lendo ${file.name}...`;
      try {
        const res = await extractSuapPdfStructured(file);
        if (!res || !res.text.trim()) {
          if (statusEl) statusEl.textContent = 'PDF sem texto selecionável.';
          showToast('Este PDF parece ser uma imagem escaneada. Tente copiar os dados no SUAP.', 'warn');
          return;
        }
        if (statusEl) statusEl.textContent = `${file.name} (${res.numPages} pág. lidas)`;
        const area = document.getElementById('imp-paste-text');
        if (area) area.value = res.text;
        analyzeBoletimText(res.text);

        if (!impState.previewRows.length) {
          showToast('Não foi possível identificar linhas de notas neste PDF. Verifique o texto extraído.', 'warn');
          return;
        }

        const autoChk = document.getElementById('imp-auto-apply-pdf');
        const shouldAutoApply = forceDirectApply || (autoChk ? autoChk.checked : true);
        if (shouldAutoApply) {
          confirmBoletimImport(file.name);
        } else {
          showToast(`${impState.previewRows.length} disciplina(s) lidas! Confira a prévia abaixo e confirme.`, 'success');
          document.getElementById('import-preview-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = 'Falha ao ler PDF.';
        showToast(err.message || 'Erro ao processar o PDF.', 'error');
      }
    }

    /** Intercepta colagem de tabela HTML direta da página web do SUAP */
    function handleBoletimClipboardPaste(ev) {
      try {
        const html = ev.clipboardData?.getData('text/html') || '';
        if (!html || !/<tr[\s>]/i.test(html) || !/<t[dh][\s>]/i.test(html)) return;

        const doc = new DOMParser().parseFromString(html, 'text/html');
        const tables = Array.from(doc.querySelectorAll('table'));
        let trs = [];
        if (tables.length) {
          tables.sort((a, b) => b.querySelectorAll('tr').length - a.querySelectorAll('tr').length);
          const main = tables[0];
          for (const sec of Array.from(main.children)) {
            if (sec.tagName === 'TR') trs.push(sec);
            else if (['THEAD', 'TBODY'].includes(sec.tagName)) {
              trs.push(...Array.from(sec.children).filter(x => x.tagName === 'TR'));
            }
          }
        } else {
          trs = Array.from(doc.querySelectorAll('tr'));
        }

        trs = trs.filter(tr => {
          if (tr.classList.contains('hidden') || tr.hasAttribute('hidden')) return false;
          const cells = Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH');
          if (!cells.length) return false;
          if (cells.length === 1 && (parseInt(cells[0].getAttribute('colspan') || '1', 10) >= 4)) return false;
          return true;
        });
        if (trs.length < 2) return;

        const grid = [];
        const isHdr = [];
        trs.forEach((tr, rIdx) => {
          if (!grid[rIdx]) grid[rIdx] = [];
          const cells = Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH');
          const hdr = (tr.parentElement && tr.parentElement.tagName === 'THEAD') || cells.every(c => c.tagName === 'TH');
          isHdr[rIdx] = hdr;
          let cIdx = 0;
          for (const cell of cells) {
            while (grid[rIdx][cIdx] !== undefined) cIdx++;
            const cs = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10) || 1);
            const rs = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10) || 1);
            let txt = (cell.innerText || cell.textContent || '').replace(/\s+/g, ' ').trim();
            if (!txt && !hdr) txt = '-';
            for (let dr = 0; dr < rs; dr++) {
              if (!grid[rIdx + dr]) grid[rIdx + dr] = [];
              for (let dc = 0; dc < cs; dc++) {
                grid[rIdx + dr][cIdx + dc] = (dr > 0 && !hdr) ? '-' : txt;
              }
            }
            cIdx += cs;
          }
        });

        const maxC = grid.reduce((m, r) => Math.max(m, r ? r.length : 0), 0);
        const hdrRows = [];
        for (let r = 0; r < grid.length; r++) {
          if (isHdr[r]) hdrRows.push(r);
          else if (hdrRows.length) break;
        }

        const out = [];
        if (hdrRows.length) {
          const combined = [];
          for (let c = 0; c < maxC; c++) {
            const parts = [];
            for (const hr of hdrRows) {
              const v = String((grid[hr] && grid[hr][c]) || '').trim();
              if (v && v !== '-' && !parts.includes(v)) parts.push(v);
            }
            combined.push(parts.length ? parts[parts.length - 1] : '-');
          }
          // Marca N/F de NAF após MD
          const mdIdx = combined.findIndex(h => normalizeText(h) === 'md');
          if (mdIdx !== -1) {
            for (let c = mdIdx + 1; c < combined.length; c++) {
              if (/^(n|f)$/i.test(combined[c])) combined[c] = `NAF_${combined[c].toUpperCase()}`;
            }
          }
          out.push(combined.join('\t'));
        }
        for (let r = 0; r < grid.length; r++) {
          if (hdrRows.includes(r) || !grid[r]) continue;
          const row = Array.from({ length: maxC }, (_, c) => {
            const v = grid[r][c];
            return v === undefined || v === '' ? '-' : String(v).trim();
          });
          if (row.some(x => x !== '-')) out.push(row.join('\t'));
        }

        if (out.length >= 2) {
          ev.preventDefault();
          const tsv = out.join('\n');
          document.getElementById('imp-paste-text').value = tsv;
          analyzeBoletimText(tsv);
          showToast('Tabela HTML do SUAP alinhada automaticamente!', 'success');
        }
      } catch (e) { /* fallback texto */ }
    }

    let pasteDebounce = null;
    function scheduleAnalyzePaste() {
      clearTimeout(pasteDebounce);
      pasteDebounce = setTimeout(() => {
        const val = document.getElementById('imp-paste-text').value;
        if (val.trim().length > 8) analyzeBoletimText(val);
      }, 280);
    }

    function analyzeCurrentPasteText() {
      const val = document.getElementById('imp-paste-text').value;
      if (!val.trim()) {
        showToast('Cole o texto do boletim primeiro.', 'warn');
        return;
      }
      analyzeBoletimText(val);
    }

    function loadSampleIfmgBoletim() {
      const sample = [
        '#META: Curso: Curso Técnico Integrado (Exemplo Fictício) Frequência: 92,00%',
        'Diário\tDisciplina\tC. H. Aula\tT. de Aulas\tT. Faltas\t% Freq.\tSituação\tN1E\tR1E\tNF1\tF1\tN2E\tR2P\tNF2\tF2\tN3\tF3\tMD\tNAF_N\tNAF_F\tMFD/Conceito',
        '10001\tEXEMPLO.101 - Matemática Aplicada (Exemplo)\t108.00\t90\t4\t95,55%\tCursando\t14,0\t21,0\t21,0\t2\t23,0\t-\t23,0\t2\t0,0\t0\t44,0\t-\t0\t44,0',
        '10002\tEXEMPLO.102 - Física Geral (Exemplo)\t72.00\t60\t6\t90,00%\tCursando\t20,0\t-\t20,0\t4\t22,5\t19,0\t22,5\t2\t18,5\t0\t61,0\t-\t0\t61,0',
        '10003\tEXEMPLO.103 - Lógica e Algoritmos (Exemplo)\t72.00\t60\t2\t96,66%\tCursando\t18,0\t-\t18,0\t2\t25,0\t-\t25,0\t0\t10,0\t0\t53,0\t-\t0\t53,0'
      ].join('\n');
      document.getElementById('imp-paste-text').value = sample;
      analyzeBoletimText(sample);
      showToast('Exemplo fictício carregado na prévia!', 'info');
    }

    /**
     * Parser de linha em texto puro copiado direto do visualizador de PDF (ex.: Chrome/Edge Ctrl+C),
     * onde R1E/R2P em branco somem e NF1/NF2 repetem max(Nota, Rec) antes das faltas inteiras F1/F2/F3!
     */
    function parsePlainTextIfmgRow(line) {
      const m = line.match(/^(\d{4,7})?\s*(.+?)\s+(\d{2,3}(?:[.,]\d{2})?)\s+(\d{1,3})\s+(\d{1,3})\s+(\d{1,3}(?:[.,]\d{1,2})?%)\s+(Cursando|Aprovad[oa](?:\s+por\s+[\w\s]+|\s+no\s+conselho)?|Reprovad[oa](?:\s+por\s+[\w\s]+)?|Prova\s+Final|Em\s+Exame(?:\s+Final)?|Matriculad[oa])\s+(.+)$/i);
      if (!m) return null;

      const codigoDiario = m[1] ? String(m[1]).trim() : '';
      const rawName = cleanIfmgDisciplineName(m[2]);
      const cargaHoraria = parseNumOrNull(m[3]);
      const aulasDadas = parseNumOrNull(m[4]);
      const tFaltas = Number(m[5]);
      const pctFreq = parseNumOrNull(m[6].replace('%', ''));
      const situacao = String(m[7] || '').trim();
      let tokens = m[8].trim().split(/\s+/);

      // Remove cauda de resumo SUAP: MD [NAF_N] NAF_F(int) MFD
      if (tokens.length >= 6) {
        const last = parseNumOrNull(tokens[tokens.length - 1]);
        const penult = tokens[tokens.length - 2];
        const ante3 = parseNumOrNull(tokens[tokens.length - 3]);
        const ante4 = parseNumOrNull(tokens[tokens.length - 4]);
        if (last !== null && isPlainInt(penult) && ante3 !== null && Math.abs(last - ante3) <= 0.3) {
          tokens = tokens.slice(0, tokens.length - 3);
        } else if (last !== null && isPlainInt(penult) && ante3 !== null && ante4 !== null && isCommaGrade(tokens[tokens.length - 1])) {
          tokens = tokens.slice(0, tokens.length - 4);
        } else if (last !== null && parseNumOrNull(penult) !== null && Math.abs(last - parseNumOrNull(penult)) <= 0.3) {
          tokens = tokens.slice(0, tokens.length - 2);
        }
      }

      // Divide os tokens restantes em blocos terminados por um inteiro puro (F1, F2, F3)
      const blocks = [];
      let curGrades = [];
      for (const tok of tokens) {
        if (isPlainInt(tok) && curGrades.length >= 1) {
          blocks.push({ grades: curGrades, faltas: Number(tok) });
          curGrades = [];
        } else if (!/^[-–—]+$/.test(tok)) {
          const g = parseNumOrNull(tok);
          if (g !== null) curGrades.push(g);
        }
      }

      if (blocks.length < 2) return null;
      const stages = makeDefaultStages();
      const prelimCount = Math.min(4, blocks.length);
      for (let s = 0; s < prelimCount; s++) {
        const g = blocks[s].grades;
        const faltasStage = Number.isFinite(blocks[s].faltas) ? blocks[s].faltas : null;
        if (g.length >= 3) {
          // [N_E, R_E, NF] -> descarta NF (g[2])!
          stages[s] = { nota: g[0], rec: g[1], faltas: faltasStage, items: [] };
        } else if (g.length === 2) {
          // No boletim IFMG sem recuperação feita, R_E fica em branco e aparece [N_E, NF] iguais!
          if (Math.abs(g[0] - g[1]) <= 0.05) {
            stages[s] = { nota: g[0], rec: 0, faltas: faltasStage, items: [] };
          } else {
            stages[s] = { nota: g[0], rec: g[1], faltas: faltasStage, items: [] };
          }
        } else if (g.length === 1) {
          stages[s] = { nota: g[0], rec: 0, faltas: faltasStage, items: [] };
        }
      }

      // Salvaguarda extra: se um 4º bloco por acaso for MD + NAF_F residual (igual à soma dos 3 trimestres), zera o 4º
      let finalBlocksCount = prelimCount;
      if (prelimCount === 4) {
        const sum3 = evaluateTrimester(stages[0]).effective + evaluateTrimester(stages[1]).effective + evaluateTrimester(stages[2]).effective;
        if (Math.abs(stages[3].nota - sum3) <= 0.4) {
          stages[3] = { nota: 0, rec: 0, faltas: null, items: [] };
          finalBlocksCount = 3;
        }
      }

      return {
        name: rawName,
        stages,
        pctFreq,
        tFaltas,
        blocksCount: finalBlocksCount,
        meta: {
          codigoDiario,
          cargaHoraria,
          aulasDadas,
          faltasTotal: Number.isFinite(tFaltas) ? tFaltas : null,
          freqPct: pctFreq,
          situacao
        }
      };
    }

    /** Analisa boletim colado ou extraído do PDF */
    function analyzeBoletimText(rawText) {
      impState.rawText = rawText;

      // 1. Extrai Frequência Global Oficial do cabeçalho do boletim ("Frequência: 92,00%")
      const hdrFreqMatch = rawText.match(/Frequ[êe]ncia\s*:\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*%/i);
      let headerFreqVal = hdrFreqMatch ? parseNumOrNull(hdrFreqMatch[1]) : null;

      // Opcional: Curso para subtítulo discreto
      const cursoMatch = rawText.match(/Curso\s*:\s*([^\n\r\t|]+?)(?=\s+Frequ[êe]ncia|\s+Per[íi]odo|$)/i);
      const detectedCourse = cursoMatch ? cursoMatch[1].trim() : '';

      const rawLines = String(rawText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean);

      // Une linhas de disciplinas quebradas em texto puro (tanto ordem Chrome/OCR quanto ordem Y-ordenada)
      const mergedLines = [];
      let ignoredPre = 0;
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (line.startsWith('#META:')) continue;
        const norm = normalizeText(line);
        if (NOISE_LINE_RX.test(norm)) {
          ignoredPre++;
          continue;
        }

        const next = rawLines[i + 1];
        const isNameFragment = !line.includes('\t') &&
          !/\d{1,3}(?:[.,]\d{1,2})?%/.test(line) &&
          !SITUACAO_RX.test(norm) &&
          line.split(/\s+/).filter(isShortHeaderToken).length < 4 &&
          /[A-Za-zÀ-ÿ]/.test(line) &&
          !/^(diario|disciplina|aula|aulas|faltas|freq\.?|conceito)$/i.test(norm) &&
          line.length < 110;

        // Caso A (Y-ordenado): fragmento superior antes de "15914 72.00 66..." (sem nome na linha numérica)
        if (isNameFragment && next && /^\d{4,7}\s+\d{2,3}(?:[.,]\d{2})?\s+/.test(next)) {
          rawLines[i + 1] = next.replace(/^(\d{4,7})\s+/, `$1 ${line} `);
          continue;
        }
        // Caso B (Chrome/OCR): "10001 COD.101 - Nome Longo..." seguido de "Parte 2 72.00 66..."
        if (isNameFragment && /^\d{4,7}\s+/.test(line) && next && /\d{1,3}(?:[.,]\d{1,2})?%/.test(next) && !next.includes('\t') && !/^\d{4,7}\s+/.test(next)) {
          rawLines[i + 1] = `${line} ${next}`;
          continue;
        }
        // Caso C (Y-ordenado pós-linha): "2D e 3D" logo após uma linha já mesclada do Caso A
        if (
          isNameFragment &&
          !/^\d{4,7}\s+/.test(line) &&
          mergedLines.length > 0 &&
          !mergedLines[mergedLines.length - 1].includes('\t') &&
          /\d{1,3}(?:[.,]\d{1,2})?%/.test(mergedLines[mergedLines.length - 1]) &&
          (!next || /^\d{4,7}\s+/.test(next) || NOISE_LINE_RX.test(normalizeText(next)))
        ) {
          mergedLines[mergedLines.length - 1] = mergedLines[mergedLines.length - 1].replace(
            /^(\d{4,7}\s+.+?)\s+(\d{2,3}(?:[.,]\d{2})?\s+\d{1,3}\s+\d{1,3}\s+\d{1,3}(?:[.,]\d{1,2})?%)/,
            `$1 ${line} $2`
          );
          continue;
        }

        mergedLines.push(line);
      }

      let headerCols = [];
      const tabRows = [];
      const plainParsedRows = [];
      let ignored = ignoredPre;
      const rowFreqs = [];

      for (const line of mergedLines) {
        const norm = normalizeText(line);
        if (NOISE_LINE_RX.test(norm)) { ignored++; continue; }

        if (line.includes('\t')) {
          const cols = line.split('\t').map(c => c.trim() || '-');
          if (/\bdisciplina\b/.test(norm) || cols.filter(isShortHeaderToken).length >= 5) {
            headerCols = cols;
            ignored++;
            continue;
          }
          const hasSitOrPct = cols.some(c => SITUACAO_RX.test(normalizeText(c)) || /%$/.test(c));
          const hasAlpha = cols.some(c => /[A-Za-zÀ-ÿ]{3,}/.test(c) && !SITUACAO_RX.test(normalizeText(c)));
          if (hasSitOrPct && hasAlpha) {
            tabRows.push(cols);
          } else {
            ignored++;
          }
        } else {
          const pRow = parsePlainTextIfmgRow(line);
          if (pRow) {
            plainParsedRows.push(pRow);
            if (pRow.pctFreq !== null) rowFreqs.push(pRow.pctFreq);
          } else {
            ignored++;
          }
        }
      }

      const preview = [];
      let detectedModeLabel = '3 Trimestres (IFMG)';
      let detectedStages = 3;

      if (tabRows.length > 0) {
        const maxC = tabRows.reduce((m, r) => Math.max(m, r.length), 0);
        const roles = Array(maxC).fill('ignore');

        if (headerCols.length >= 6) {
          let curStg = 0;
          const mdColIdx = headerCols.findIndex(h => normalizeText(h) === 'md');
          const hasExplicitNumberedStage = headerCols.some(hc => {
            const hn = normalizeText(hc).replace(/[ªº]/g, '');
            return /^n([1-4])e?$/.test(hn) || /^([1-4])[ao.]?\s*(?:trim|etapa|bim)/.test(hn);
          });

          for (let c = 0; c < Math.min(maxC, headerCols.length); c++) {
            const h = normalizeText(headerCols[c]).replace(/[ªº]/g, '');
            if (/\bdisciplina\b/.test(h)) { roles[c] = 'name'; continue; }
            if (/^diario$/.test(h)) { roles[c] = 'meta_diario'; continue; }
            if (/^c\.?\s*h\.?/.test(h)) { roles[c] = 'meta_ch'; continue; }
            if (/^t\.?\s*(?:de\s*)?aulas$/.test(h)) { roles[c] = 'meta_aulas'; continue; }
            if (/^t\.?\s*faltas$/.test(h)) { roles[c] = 'meta_faltas'; continue; }
            if (/^%?\s*freq/.test(h)) { roles[c] = 'meta_freq'; continue; }
            if (/^situacao$/.test(h)) { roles[c] = 'meta_situacao'; continue; }
            if (mdColIdx !== -1 && c >= mdColIdx) { roles[c] = 'ignore'; continue; }

            // Faltas por etapa (F1..F4)
            const mFalta = h.match(/^f([1-4])$/);
            if (mFalta) {
              roles[c] = `e${mFalta[1]}_f`;
              continue;
            }

            // Ignora estritamente NF1, NF2, NF3, NF4, MD, NAF, MFD, Total
            if (/^(nf[1-4]|f|falta|faltas|md|naf.*|mfd.*|nota\s*total|total|soma)$/.test(h)) {
              roles[c] = 'ignore';
              continue;
            }
            // Notas oficiais por etapa/trimestre: N1E, N2E, N3E, N3, N1, N2...
            const mNota = h.match(/^n([1-4])e?$/) || h.match(/^([1-4])[ao.]?\s*(?:trim|etapa|bim)/);
            if (mNota) {
              const st = Number(mNota[1]);
              curStg = st;
              roles[c] = `e${st}_n`;
              if (st === 4) detectedStages = 4;
              continue;
            }
            // Recuperações oficiais: R1E, R1P, R2E, R2P, R3E, R3P, Rec 1...
            const mRec = h.match(/^r([1-4])[ep]?$/) || h.match(/^rec\.?\s*([1-4])$/);
            if (mRec) {
              const st = Number(mRec[1]);
              roles[c] = `e${st}_r`;
              continue;
            }
            if (!hasExplicitNumberedStage && (h === 'n' || h === 'nota')) {
              curStg++;
              if (curStg <= 4) roles[c] = `e${curStg}_n`;
            } else if (!hasExplicitNumberedStage && (h === 'rec' || h === 'r' || h === 'recuperacao')) {
              const st = Math.max(1, curStg);
              if (st <= 4) roles[c] = `e${st}_r`;
            }
          }
          detectedModeLabel = `SUAP IFMG (${detectedStages === 3 ? '3 Trimestres' : '4 Bimestres'} • NF/MD descartados)`;
        } else {
          // Sem cabeçalho em tabRows: usa parser estrutural por blocos (Nota, [Rec], [NF], Falta)
          roles[1] = 'name';
        }

        for (const r of tabRows) {
          const pctCell = r.find(c => /^\d{1,3}(?:[.,]\d{1,2})?%$/.test(c));
          if (pctCell) {
            const pf = parseNumOrNull(pctCell.replace('%', ''));
            if (pf !== null) rowFreqs.push(pf);
          }

          const stages = makeDefaultStages();
          const meta = {};
          let name = '';

          if (roles.some(x => x.startsWith('e'))) {
            for (let c = 0; c < roles.length; c++) {
              const role = roles[c];
              if (role === 'name') name = cleanIfmgDisciplineName(r[c]);
              else if (role === 'meta_diario') meta.codigoDiario = String(r[c] || '').replace(/[^\w-]/g, '');
              else if (role === 'meta_ch') meta.cargaHoraria = parseNumOrNull(r[c]);
              else if (role === 'meta_aulas') meta.aulasDadas = parseNumOrNull(r[c]);
              else if (role === 'meta_faltas') meta.faltasTotal = parseNumOrNull(r[c]);
              else if (role === 'meta_freq') meta.freqPct = parseNumOrNull(String(r[c] || '').replace('%', ''));
              else if (role === 'meta_situacao') meta.situacao = r[c] === '-' ? '' : String(r[c] || '').trim();
              else if (/^e([1-4])_(n|r|f)$/.test(role)) {
                const [, sIdx, kind] = role.match(/^e([1-4])_(n|r|f)$/);
                const idx = Number(sIdx) - 1;
                if (kind === 'n') stages[idx].nota = parseNumOrNull(r[c]) ?? 0;
                else if (kind === 'r') stages[idx].rec = parseRecZeroDefault(r[c]); // Sempre 0 se '-' ou vazio!
                else if (kind === 'f') stages[idx].faltas = parseNumOrNull(r[c]);
              }
            }
          } else {
            const joined = r.filter(x => x !== '-').join(' ');
            const fallbackParsed = parsePlainTextIfmgRow(joined);
            if (fallbackParsed) {
              name = fallbackParsed.name;
              Object.assign(meta, fallbackParsed.meta || {});
              for (let i = 0; i < 4; i++) stages[i] = fallbackParsed.stages[i];
            }
          }

          if (!name) {
            const cand = r.find(c => /[A-Za-zÀ-ÿ]{3,}/.test(c) && !SITUACAO_RX.test(normalizeText(c)));
            name = cleanIfmgDisciplineName(cand || 'Disciplina');
          }
          preview.push({ included: true, name, meta, stages });
        }
      } else if (plainParsedRows.length > 0) {
        detectedModeLabel = 'Texto SUAP IFMG (3 Trimestres • NF e MD descartados)';
        for (const pr of plainParsedRows) {
          preview.push({ included: true, name: pr.name, meta: pr.meta || {}, stages: pr.stages });
        }
      }

      // Cálculo da sugestão de % de Faltas Geral
      if (headerFreqVal !== null && headerFreqVal <= 100) {
        const absPct = Math.max(0, Math.round((100 - headerFreqVal) * 100) / 100);
        impState.suggestedAbsencePct = absPct;
        impState.absenceHint = `Cabeçalho oficial SUAP: Frequência ${formatCompactBR(headerFreqVal)}% → ${formatCompactBR(absPct)}% de faltas.`;
      } else if (rowFreqs.length > 0) {
        const avgFreq = rowFreqs.reduce((a, b) => a + b, 0) / rowFreqs.length;
        const absPct = Math.max(0, Math.round((100 - avgFreq) * 100) / 100);
        impState.suggestedAbsencePct = absPct;
        impState.absenceHint = `Frequência média calculada: ${formatCompactBR(avgFreq)}% → ${formatCompactBR(absPct)}% de faltas.`;
      } else {
        impState.suggestedAbsencePct = null;
        impState.absenceHint = 'Nenhum percentual detectado (você pode informar manualmente).';
      }

      impState.detectedStages = detectedStages;
      impState.detectedCourse = detectedCourse;
      impState.detectedInfo = detectedModeLabel;
      impState.ignoredLinesCount = ignored;
      impState.previewRows = preview;
      impState.applyAbsencePct = impState.suggestedAbsencePct !== null;

      document.getElementById('imp-absence-pct-input').value =
        impState.suggestedAbsencePct !== null ? formatCompactBR(impState.suggestedAbsencePct) : '';
      document.getElementById('imp-apply-absence-chk').checked = impState.applyAbsencePct;
      document.getElementById('imp-absence-hint').textContent = impState.absenceHint;

      renderImportPreview();
    }

    function onImportAbsenceInput(val) {
      const n = parseNumOrNull(val);
      impState.suggestedAbsencePct = n !== null && n <= 100 ? n : null;
      if (impState.suggestedAbsencePct !== null) {
        impState.applyAbsencePct = true;
        document.getElementById('imp-apply-absence-chk').checked = true;
      }
    }

    function invertImportAbsencePct() {
      const inp = document.getElementById('imp-absence-pct-input');
      const cur = parseNumOrNull(inp.value);
      if (cur === null || cur > 100) return;
      const inv = Math.max(0, Math.round((100 - cur) * 100) / 100);
      impState.suggestedAbsencePct = inv;
      inp.value = formatCompactBR(inv);
      showToast(`Convertido para ${formatCompactBR(inv)}%!`, 'info');
    }

    function scaleImportPreview(mult) {
      if (!impState.previewRows.length) return;
      impState.previewRows.forEach(r => r.stages.forEach(s => {
        s.nota = Math.round((s.nota * mult) * 100) / 100;
        s.rec = Math.round((s.rec * mult) * 100) / 100;
      }));
      renderImportPreview();
      showToast('Escala das notas da prévia ajustada (÷10)!', 'info');
    }

    function updateImportPreviewCell(rowIdx, field, val) {
      const r = impState.previewRows[rowIdx];
      if (!r) return;
      if (field === 'included') r.included = Boolean(val);
      else if (field === 'name') r.name = val;
      else {
        const [, idxStr, kind] = field.match(/^e([0-3])_(n|r)$/);
        const idx = Number(idxStr);
        if (kind === 'n') r.stages[idx].nota = Math.max(0, parseNumOrNull(val) ?? 0);
        else r.stages[idx].rec = Math.max(0, parseRecZeroDefault(val));
      }
      renderImportPreview();
    }

    function renderImportPreview() {
      document.getElementById('import-preview-section').classList.remove('hidden');
      document.getElementById('imp-detected-badge').textContent = impState.detectedInfo || '3 Trimestres';
      document.getElementById('imp-noise-badge').textContent = `${impState.ignoredLinesCount} linha(s) auxiliares ignoradas`;

      const stages = impState.detectedStages || 3;
      const includedCount = impState.previewRows.filter(r => r.included).length;
      document.getElementById('imp-preview-count').textContent = String(includedCount);
      document.getElementById('btn-confirm-import').disabled = includedCount === 0;

      document.getElementById('imp-preview-head').innerHTML = `
        <tr class="text-[11px] text-muted">
          <th class="py-2.5 px-3 w-8 text-center">✓</th>
          <th class="py-2.5 px-3">Disciplina</th>
          ${Array.from({ length: stages }, (_, i) => `<th class="py-2.5 px-2 text-center">${getPeriodName(i, stages)} (Nota / Rec)</th>`).join('')}
          <th class="py-2.5 px-3 text-right">Soma Trimestres</th>
        </tr>
      `;

      if (!impState.previewRows.length) {
        document.getElementById('imp-preview-body').innerHTML = `
          <tr>
            <td colspan="${stages + 3}" class="py-8 text-center text-xs text-muted">
              Nenhuma disciplina reconhecida ainda. Envie o PDF do SUAP ou cole as linhas do boletim.
            </td>
          </tr>
        `;
        return;
      }

      document.getElementById('imp-preview-body').innerHTML = impState.previewRows.map((row, idx) => {
        let sum = 0;
        const cols = Array.from({ length: stages }, (_, s) => {
          const ev = evaluateTrimester(row.stages[s]);
          sum += ev.effective;
          return `
            <td class="py-2 px-1.5 text-center">
              <div class="inline-flex items-center gap-1">
                <input type="text" inputmode="decimal" value="${formatCompactBR(ev.nota)}"
                  onchange="updateImportPreviewCell(${idx}, 'e${s}_n', this.value)"
                  title="Nota do ${getPeriodName(s, stages)}"
                  class="w-12 text-center px-1 py-1 rounded-md surface-subtle text-[11px] font-semibold outline-none" />
                <input type="text" inputmode="decimal" value="${formatCompactBR(ev.rec)}"
                  onchange="updateImportPreviewCell(${idx}, 'e${s}_r', this.value)"
                  title="Recuperação (0 = não fez)"
                  class="w-12 text-center px-1 py-1 rounded-md surface-subtle text-[11px] outline-none ${ev.usedRec ? 'ring-1 ring-emerald-500 font-extrabold text-emerald-400' : 'text-muted'}" />
              </div>
              ${ev.usedRec ? `<div class="text-[9px] font-extrabold text-emerald-500 mt-0.5">Vale Rec (${formatNumBR(ev.effective)})</div>` : ''}
            </td>
          `;
        }).join('');

        return `
          <tr class="${row.included ? '' : 'opacity-40'}">
            <td class="py-2 px-3 text-center">
              <input type="checkbox" ${row.included ? 'checked' : ''} onchange="updateImportPreviewCell(${idx}, 'included', this.checked)" class="accent-indigo-600" />
            </td>
            <td class="py-2 px-3">
              <input type="text" value="${escapeHTML(row.name)}" onchange="updateImportPreviewCell(${idx}, 'name', this.value)"
                class="w-full min-w-[160px] px-2 py-1 rounded-md surface-subtle text-xs font-bold outline-none" />
            </td>
            ${cols}
            <td class="py-2 px-3 text-right font-extrabold ${sum >= state.config.meta ? 'text-emerald-500' : 'text-indigo-400'}">
              ${formatNumBR(sum)}
            </td>
          </tr>
        `;
      }).join('');
    }

    function confirmBoletimImport(sourceName, opts = {}) {
      const selected = impState.previewRows.filter(r => r.included && r.name.trim());
      if (!selected.length) return;

      const prevSnapshot = state.subjects.map(s => ({
        name: s.name,
        meta: s.meta ? Object.assign({}, s.meta) : {},
        stages: s.stages.map(st => ({ nota: st.nota ?? 0, rec: st.rec ?? 0, faltas: st.faltas ?? null }))
      }));
      const prevAbsPct = state.absencePct;

      state.config.stages = impState.detectedStages === 4 ? 4 : 3;
      if (impState.detectedCourse) {
        state.studentInfo = `Curso: ${impState.detectedCourse}`;
      }

      const existingByNorm = new Map(state.subjects.map(s => [normalizeText(s.name), s]));
      const buildMergedSubject = r => {
        const prev = existingByNorm.get(normalizeText(r.name));
        const mergedMeta = normalizeSubjectMeta(Object.assign({}, prev?.meta || {}, r.meta || {}));
        const mergedStages = makeDefaultStages().map((_, i) => {
          const src = (r.stages && r.stages[i]) || {};
          const prevSt = (prev && prev.stages && prev.stages[i]) || {};
          const incomingFaltas = parseNumOrNull(src.faltas);
          const incomingMaxPts = parseNumOrNull(src.maxPoints);
          return {
            nota: src.nota ?? 0,
            suapGradePosted: src.suapGradePosted,
            rec: src.rec ?? 0,
            faltas: incomingFaltas !== null ? incomingFaltas : (parseNumOrNull(prevSt.faltas)),
            maxPoints: incomingMaxPts !== null ? incomingMaxPts : parseNumOrNull(prevSt.maxPoints),
            items: Array.isArray(src.items) && src.items.length
              ? normalizeStageItems(src.items)
              : normalizeStageItems(prevSt.items)
          };
        });
        return {
          id: prev ? prev.id : uid(),
          name: r.name.trim(),
          meta: mergedMeta,
          stages: mergedStages
        };
      };

      if (impState.applyMode === 'replace') {
        state.subjects = selected.map(buildMergedSubject);
      } else {
        selected.forEach(r => {
          const built = buildMergedSubject(r);
          const idx = state.subjects.findIndex(s => normalizeText(s.name) === normalizeText(r.name));
          if (idx !== -1) state.subjects[idx] = built;
          else state.subjects.push(built);
        });
      }

      if (impState.applyAbsencePct && impState.suggestedAbsencePct !== null) {
        state.absencePct = impState.suggestedAbsencePct;
      }

      if (sourceName && typeof sourceName === 'string') {
        state.lastImport = { name: sourceName, at: new Date().toISOString(), count: selected.length };
      }

      detectAndNotifyBoletimChanges(prevSnapshot, prevAbsPct, state.subjects, state.absencePct);
      const syncDiffEntries = computeBoletimSyncDiff(prevSnapshot, prevAbsPct, state.subjects, state.absencePct, state.config);
      recordSyncDiffBatch('suap', sourceName || 'Boletim SUAP', syncDiffEntries);
      saveState();

      if (opts.silent) {
        renderAll();
        return;
      }
      closeModal('modal-import');
      switchTab('suap');
      showToast(`${selected.length} disciplinas importadas com sucesso!`, 'success');
    }

    /* =========================================================================
       8. ABA 3: MOODLE (AVA) — .ICS E COLAGEM EM PORTUGUÊS
       ========================================================================= */
    function saveMoodleUrlInline(val) {
      if (!val.trim()) return;
      state.config.moodleUrl = normalizeUrl(val, 'https://ava.betim.ifmg.edu.br/moodle/');
      saveState();
      syncHeaderAndBadges();
      showToast('Endereço do Moodle salvo!', 'success');
    }

    function parseIcsDateToISO(rawVal, isExclusiveEnd = false) {
      const s = String(rawVal || '').trim();
      const utc = s.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/i);
      if (utc) {
        const [, Y, M, D, h, m, sec] = utc.map(Number);
        return toLocalISO(new Date(Date.UTC(Y, M - 1, D, h, m, sec)));
      }
      const dm = s.match(/(\d{4})(\d{2})(\d{2})/);
      if (!dm) return addDaysISO(3);
      const dt = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), 12, 0, 0);
      if (isExclusiveEnd && !s.includes('T')) dt.setDate(dt.getDate() - 1);
      return toLocalISO(dt);
    }

    function unescapeIcs(str) {
      return String(str || '')
        .replace(/\\n/gi, ' ')
        .replace(/\\,/g, ',')
        .replace(/\\;/g, ';')
        .replace(/\\\\/g, '\\')
        .trim();
    }

    function parseIcsContent(icsText) {
      const unfolded = String(icsText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/\n[ \t]/g, '');

      const events = [];
      let cur = null;
      for (const line of unfolded.split('\n')) {
        if (line === 'BEGIN:VEVENT') {
          cur = { uidIcs: '', summary: '', categories: '', dtstart: '', dtend: '', description: '' };
          continue;
        }
        if (line === 'END:VEVENT' && cur) {
          if (cur.summary) {
            events.push({
              uidIcs: cur.uidIcs,
              title: unescapeIcs(cur.summary),
              categories: unescapeIcs(cur.categories),
              dueDate: cur.dtstart ? parseIcsDateToISO(cur.dtstart, false) : parseIcsDateToISO(cur.dtend, true),
              description: unescapeIcs(cur.description)
            });
          }
          cur = null;
          continue;
        }
        if (!cur) continue;
        const idx = line.indexOf(':');
        if (idx === -1) continue;
        const prop = line.slice(0, idx).split(';')[0].toUpperCase();
        const val = line.slice(idx + 1);
        if (prop === 'UID') cur.uidIcs = val.trim();
        else if (prop === 'SUMMARY') cur.summary = val;
        else if (prop === 'CATEGORIES') cur.categories = val;
        else if (prop === 'DTSTART') cur.dtstart = val;
        else if (prop === 'DTEND') cur.dtend = val;
        else if (prop === 'DESCRIPTION') cur.description = val;
      }
      return events;
    }

    function importMoodleEvents(events, opts = {}) {
      const hadPriorMoodle = state.tasks.some(t => t.source === 'moodle');
      let added = 0;
      let skipped = 0;
      const newTitles = [];
      const changedDeadlines = [];
      const diffAddedItems = [];
      const diffChangedDeadlines = [];

      for (const ev of events) {
        const existingByUid = ev.uidIcs
          ? state.tasks.find(t => t.source === 'moodle' && t.uidIcs && t.uidIcs === ev.uidIcs)
          : null;

        if (existingByUid) {
          if (ev.dueDate && existingByUid.dueDate !== ev.dueDate) {
            const oldDate = existingByUid.dueDate;
            existingByUid.dueDate = ev.dueDate;
            changedDeadlines.push(`${existingByUid.title} (${formatDateBR(oldDate)} → ${formatDateBR(ev.dueDate)})`);
            diffChangedDeadlines.push({
              title: existingByUid.title,
              subjectName: getSubjectNameById(existingByUid.subjectId) || 'Moodle (AVA)',
              oldDateBR: formatDateBR(oldDate),
              newDateBR: formatDateBR(ev.dueDate)
            });
          } else {
            skipped++;
          }
          continue;
        }

        const dupByTitleDate = state.tasks.some(t =>
          t.source === 'moodle' && normalizeText(t.title) === normalizeText(ev.title) && t.dueDate === ev.dueDate
        );
        if (dupByTitleDate) { skipped++; continue; }

        const blob = normalizeText(`${ev.title} ${ev.categories || ''} ${ev.description || ''}`);
        const matchSubj = state.subjects.find(s => {
          const baseName = normalizeText(s.name.replace(/\s*-\s*[a-z]$/i, ''));
          return baseName.length >= 4 && blob.includes(baseName);
        });

        state.tasks.push({
          id: uid(),
          uidIcs: ev.uidIcs || '',
          title: ev.title,
          source: 'moodle',
          category: 'Moodle',
          subjectId: matchSubj ? matchSubj.id : '',
          dueDate: ev.dueDate,
          priority: 'media',
          status: 'todo',
          description: ev.description || '',
          subtasks: []
        });
        added++;
        if (daysUntil(ev.dueDate) >= -AVA_MAX_OVERDUE_DAYS) {
          newTitles.push(`${ev.title} (${formatDateBR(ev.dueDate)})`);
          if (hadPriorMoodle) {
            diffAddedItems.push({
              title: ev.title,
              subjectName: matchSubj ? matchSubj.name : 'Moodle (AVA)',
              dueDateBR: formatDateBR(ev.dueDate)
            });
          }
        }
      }

      if (state.notifPrefs?.moodle !== false) {
        if (hadPriorMoodle && newTitles.length > 0) {
          const nNew = newTitles.length;
          const body = nNew === 1
            ? newTitles[0]
            : `${nNew} novas atividades: ${newTitles.slice(0, 2).join(' • ')}${nNew > 2 ? '...' : ''}`;
          pushChangeNotification({
            kind: 'moodle',
            title: nNew === 1 ? '🟧 Nova entrega no Moodle!' : `🟧 ${nNew} novas entregas no Moodle!`,
            body,
            tab: 'moodle'
          });
        }
        if (changedDeadlines.length > 0) {
          pushChangeNotification({
            kind: 'moodle',
            title: '📅 Prazo alterado no Moodle!',
            body: changedDeadlines.slice(0, 2).join(' • '),
            tab: 'moodle'
          });
        }
      }

      const moodleDiffEntries = computeMoodleSyncDiff(diffAddedItems, diffChangedDeadlines);
      recordSyncDiffBatch('moodle', 'Moodle (AVA)', moodleDiffEntries);

      saveState();
      renderAll();
      if (!opts.silent) {
        showToast(`${added} entrega(s) adicionada(s)${changedDeadlines.length ? `, ${changedDeadlines.length} prazo(s) atualizado(s)` : ''}${skipped ? ` (${skipped} já existiam)` : ''}!`, (added || changedDeadlines.length) ? 'success' : 'info');
      }
    }

    function handleIcsDrop(ev) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('dropzone-active');
      const file = ev.dataTransfer?.files?.[0];
      if (file) readIcsFile(file);
    }

    function handleIcsFileUpload(ev) {
      const file = ev.target.files?.[0];
      if (file) readIcsFile(file);
      ev.target.value = '';
    }

    function readIcsFile(file) {
      const reader = new FileReader();
      reader.onload = e => {
        const events = parseIcsContent(e.target.result);
        if (!events.length) {
          showToast('Nenhum evento encontrado neste arquivo .ics.', 'warn');
          return;
        }
        importMoodleEvents(events);
      };
      reader.readAsText(file, 'utf-8');
    }

    function loadSampleIcs() {
      const d1 = addDaysISO(3).replace(/-/g, '');
      const d2 = addDaysISO(6).replace(/-/g, '');
      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:ifmg-sample-ics-1',
        'SUMMARY:Lista Online — Biologia Celular',
        'CATEGORIES:Biologia',
        `DTSTART:${d1}T180000`,
        'DESCRIPTION:Responder no AVA até 23h59.',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'UID:ifmg-sample-ics-2',
        'SUMMARY:Envio de Projeto — Manufactura + CNC',
        `DTSTART:${d2}T180000`,
        'DESCRIPTION:Anexar código G-Code.',
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n');
      importMoodleEvents(parseIcsContent(ics));
    }

    function parseDateFromPortugueseText(line) {
      const yr = new Date().getFullYear();
      const iso = line.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
      if (iso) return { dueDate: `${iso[1]}-${iso[2]}-${iso[3]}`, matched: iso[0] };

      const br = line.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
      if (br) {
        const dd = br[1].padStart(2, '0');
        const mm = br[2].padStart(2, '0');
        const yy = br[3] ? (br[3].length === 2 ? '20' + br[3] : br[3]) : String(yr);
        return { dueDate: `${yy}-${mm}-${dd}`, matched: br[0] };
      }

      const months = { jan:'01', fev:'02', mar:'03', abr:'04', mai:'05', jun:'06', jul:'07', ago:'08', set:'09', out:'10', nov:'11', dez:'12' };
      const norm = normalizeText(line);
      const ext = norm.match(/\b(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z.]*(?:\s+(?:de\s+)?(20\d{2}))?/);
      if (ext) {
        const dd = ext[1].padStart(2, '0');
        const mm = months[ext[2]];
        const yy = ext[3] || String(yr);
        return { dueDate: `${yy}-${mm}-${dd}`, matched: '' };
      }
      return null;
    }

    /** Detecta linha que é só cabeçalho de data (ex.: "quarta-feira, 3 de dezembro, 23:59") da página "Próximos eventos" */
    function parseMoodleDateHeader(line) {
      const parsed = parseDateFromPortugueseText(line);
      if (!parsed) return null;
      const rest = normalizeText(line)
        .replace(/(segunda|terca|quarta|quinta|sexta|sabado|domingo)(-feira)?/g, '')
        .replace(/\b\d{1,2}\s+(?:de\s+)?(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z.]*(?:\s+(?:de\s+)?20\d{2})?/g, '')
        .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?/g, '')
        .replace(/\b\d{1,2}[:h]\d{2}\b/g, '')
        .replace(/[^a-z0-9]/g, '');
      return rest.length === 0 ? parsed : null;
    }

    function cleanMoodleEventTitle(raw) {
      return String(raw || '')
        .replace(/\s+(est[aá]\s+marcad[oa]\(?a?\)?\s+para\s+esta\s+data|is\s+due)\.?$/i, '')
        .replace(/^(evento|atividade)\s*:\s*/i, '')
        .trim();
    }

    function importMoodlePastedText() {
      const area = document.getElementById('moodle-paste-area');
      const lines = area.value.split('\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) {
        showToast('Cole ao menos uma linha com atividade.', 'warn');
        return;
      }

      const noiseRx = /^(ver|ir para( a)? atividade|abrir|mais|exportar|novo evento|hoje|pr[oó]ximos eventos|eventos|agenda|calend[aá]rio|anterior|seguinte|curso|categoria|origem|[ií]cone)\b[\s:]*$/i;
      const hasHeaders = lines.some(l => parseMoodleDateHeader(l));
      let events = [];

      if (hasHeaders) {
        // Modo "Próximos eventos" do Moodle: linha de data seguida dos títulos daquele dia
        let curDate = null;
        let curTime = '';
        for (const line of lines) {
          const hdr = parseMoodleDateHeader(line);
          if (hdr) {
            curDate = hdr.dueDate;
            const tm = line.match(/\b(\d{1,2})[:h](\d{2})\b/);
            curTime = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : '';
            continue;
          }
          if (!curDate || noiseRx.test(line) || /^\d{1,2}[:h]\d{2}$/.test(line)) continue;
          const title = cleanMoodleEventTitle(line);
          if (title.length >= 3) {
            events.push({
              uidIcs: '',
              title,
              dueDate: curDate,
              description: curTime ? `Prazo às ${curTime} • extraído do AVA` : 'Extraído do AVA por colagem'
            });
          }
        }
      } else {
        events = lines.map(line => {
          const parsed = parseDateFromPortugueseText(line);
          const dueDate = parsed ? parsed.dueDate : addDaysISO(5);
          let title = parsed && parsed.matched ? line.replace(parsed.matched, '') : line;
          title = cleanMoodleEventTitle(title.replace(/[-–—:|,]+$/, '').replace(/^[-–—:|,]+/, ''));
          return title ? { uidIcs: '', title, dueDate, description: 'Extraído por colagem rápida' } : null;
        }).filter(Boolean);
      }

      if (!events.length) {
        showToast('Não encontrei atividades neste texto. Confira o formato colado.', 'warn');
        return;
      }
      importMoodleEvents(events);
      area.value = '';
    }

    function linkMoodleSubject(taskId, subjectId) {
      const t = state.tasks.find(x => x.id === taskId);
      if (!t) return;
      t.subjectId = subjectId;
      saveState();
      renderOverviewTab();
      renderMoodleDebtPanel();
    }

    async function deleteTask(taskId) {
      const idx = state.tasks.findIndex(x => x.id === taskId);
      if (idx === -1) return;
      const removed = JSON.parse(JSON.stringify(state.tasks[idx]));
      state.tasks.splice(idx, 1);
      hapticTap(10);
      saveState();
      renderAll();
      showToast(`"${removed.title.slice(0, 36)}" removida.`, 'info', {
        actionLabel: 'Desfazer',
        onAction: () => {
          state.tasks.splice(Math.min(idx, state.tasks.length), 0, removed);
          saveState();
          renderAll();
          showToast('Atividade restaurada.', 'success', { duration: 2200 });
        }
      });
    }

    function setMoodleFilter(value) {
      const sel = document.getElementById('moodle-filter-status');
      if (sel) sel.value = value;
      renderMoodleTab();
      document.getElementById('moodle-list')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function getMoodleBase() {
      let base = normalizeUrl(state.config.moodleUrl, 'https://ava.betim.ifmg.edu.br/moodle/');
      if (!base.endsWith('/')) base += '/';
      return base;
    }

    /** Painel "O que estou devendo": totais, atalhos oficiais do AVA e lista de atrasadas por disciplina */
    function renderMoodleDebtPanel() {
      const base = getMoodleBase();
      const links = [
        { label: 'Painel / Linha do tempo', href: base + 'my/' },
        { label: 'Próximos eventos', href: base + 'calendar/view.php?view=upcoming' },
        { label: 'Minhas notas', href: base + 'grade/report/overview/index.php' }
      ];
      const linksBox = document.getElementById('moodle-quick-links');
      if (linksBox) {
        linksBox.innerHTML = links.map(l =>
          `<a href="${escapeHTML(l.href)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-subtle hover:border-orange-500/50 transition">${escapeHTML(l.label)} ↗</a>`
        ).join('');
      }
      const exp = document.getElementById('moodle-export-link');
      if (exp) exp.href = base + 'calendar/export.php';

      const pending = state.tasks.filter(t => t.source === 'moodle' && isTaskPendingActive(t));
      const expiredCount = state.tasks.filter(isMoodleExpiredOver7Days).length;
      const overdue = pending.filter(t => daysUntil(t.dueDate) < 0)
        .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
      const soon = pending.filter(t => { const d = daysUntil(t.dueDate); return d >= 0 && d <= 2; });
      const week = pending.filter(t => { const d = daysUntil(t.dueDate); return d >= 3 && d <= 7; });

      const ruleNoteEl = document.getElementById('moodle-rule-note');
      if (ruleNoteEl) {
        ruleNoteEl.textContent = `Mais de 7 dias de atraso não conta como pendente${expiredCount ? ` • ${expiredCount} encerrada(s)` : ''}.`;
      }

      const statLink = (n, label, cls, filter) =>
        `<button type="button" onclick="setMoodleFilter('${filter}')" class="hover:underline transition tabular-nums"><strong class="${cls}">${n}</strong> ${label}</button>`;
      document.getElementById('moodle-debt-summary').innerHTML = [
        statLink(overdue.length, 'atrasada(s)', overdue.length ? 'text-rose-500' : 'text-[var(--text-main)]', 'overdue'),
        statLink(soon.length, 'até 2d', soon.length ? 'text-amber-500' : 'text-[var(--text-main)]', 'pending'),
        statLink(pending.length, 'pendente(s)', 'text-[var(--text-main)]', 'pending')
      ].join('<span aria-hidden="true">·</span>');

      const listBox = document.getElementById('moodle-debt-list');
      if (!overdue.length) {
        listBox.innerHTML = '';
        return;
      }
      const groups = {};
      overdue.forEach(t => {
        const key = getSubjectNameById(t.subjectId) || 'Sem disciplina';
        (groups[key] = groups[key] || []).push(t);
      });
      listBox.innerHTML = `
        <div class="p-3.5 rounded-xl surface-subtle border border-rose-500/25 space-y-2">
          <p class="text-xs font-semibold text-rose-500">Em atraso (até 7 dias) · ${overdue.length}</p>
          ${Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length).map(name => `
            <div class="space-y-1">
              <p class="text-[11px] font-semibold text-muted">${escapeHTML(name)}</p>
              ${groups[name].map(t => `
                <label class="flex items-center justify-between gap-2 text-xs cursor-pointer">
                  <span class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" onchange="toggleTaskDoneQuick('${escapeHTML(t.id)}')" class="accent-teal-600 shrink-0" />
                    <span class="truncate">${escapeHTML(t.title)}</span>
                  </span>
                  <span class="text-[11px] font-mono text-rose-500 shrink-0 tabular-nums">${escapeHTML(formatDueLabel(t.dueDate))}</span>
                </label>`).join('')}
            </div>`).join('')}
        </div>`;
    }

    /** Tenta ler o calendário exportado pelo próprio Moodle (link com token do usuário) */
    async function syncMoodleCalendarUrl() {
      const inp = document.getElementById('moodle-ics-url');
      const url = (inp?.value || '').trim();
      if (!/^https:\/\/.+/i.test(url)) {
        showToast('Cole o link completo do calendário exportado (começa com https://).', 'warn');
        return;
      }
      try {
        showToast('Buscando calendário no AVA...', 'info');
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        const events = parseIcsContent(text);
        if (!events.length) {
          showToast('O link respondeu, mas não trouxe eventos. Exporte com "Eventos: Todos".', 'warn');
          return;
        }
        importMoodleEvents(events);
        inp.value = '';
      } catch (e) {
        showToast('O navegador bloqueou a leitura direta do AVA. Use o link "Exportar calendário", baixe o .ics e solte abaixo.', 'warn');
      }
    }

    let activeMoodleSubTab = 'tasks';
    const expandedAvaCourseIds = new Set();

    function setMoodleSubTab(subTab) {
      activeMoodleSubTab = ['grades', 'extra'].includes(subTab) ? subTab : 'tasks';
      renderMoodleTab();
      if (activeMoodleSubTab === 'grades' && getSessionToken('ava') && (!Array.isArray(state.avaGrades) || !state.avaGrades.length)) {
        syncAvaGradesToSubjects({ silent: true });
      }
    }

    function cycleExtraTaskStatus(taskId) {
      const t = state.tasks.find(x => x.id === taskId);
      if (!t) return;
      const nextMap = { todo: 'doing', doing: 'done', done: 'todo' };
      if (t.status === 'doing') {
        completeTaskWithUndo(taskId);
        return;
      }
      taskCompletionUndo.delete(t);
      t.status = nextMap[t.status] || 'done';
      hapticTap(t.status === 'done' ? 12 : 6);
      saveState();
      renderAll();
    }

    function renderExtraTasksSection() {
      const box = document.getElementById('moodle-extra-list');
      if (!box) return;
      const search = normalizeText(document.getElementById('moodle-extra-search')?.value || '');
      const filter = document.getElementById('moodle-extra-filter')?.value || 'pending';

      let list = state.tasks.filter(t => t && t.source !== 'moodle');
      if (filter === 'pending') list = list.filter(t => t.status !== 'done');
      else if (filter === 'exams') list = list.filter(t => t.status !== 'done' && isExamTask(t));
      else if (filter === 'done') list = list.filter(t => t.status === 'done');

      if (search) {
        list = list.filter(t => {
          const subjName = getSubjectNameById(t.subjectId) || '';
          return normalizeText(`${t.title} ${t.category || ''} ${t.description || ''} ${subjName}`).includes(search);
        });
      }
      list.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

      if (!list.length) {
        box.innerHTML = `
          <div class="py-8 text-center space-y-2">
            <p class="text-xs text-muted">Nenhuma prova ou trabalho cadastrado neste filtro.</p>
            <button type="button" onclick="openQuickAddModal('task')" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold surface-subtle hover:border-teal-500/40 transition">
              + Cadastrar prova ou trabalho
            </button>
          </div>`;
        return;
      }

      box.innerHTML = list.map(t => {
        const done = t.status === 'done';
        const doing = t.status === 'doing';
        const diff = daysUntil(t.dueDate);
        const exam = isExamTask(t);
        const subjName = getSubjectNameById(t.subjectId);
        const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
        const subsDone = subs.filter(s => s.done).length;
        const dueCls = (!done && diff < 0) ? 'text-rose-500 font-medium' : (!done && diff <= 2 ? 'text-amber-500 font-medium' : 'text-muted');
        const statusLabel = done ? 'Concluída' : (doing ? 'Em andamento' : 'A fazer');
        const statusBtnCls = done
          ? 'bg-emerald-500/15 text-emerald-500'
          : (doing ? 'bg-amber-500/15 text-amber-500' : 'surface-subtle text-muted hover:text-[var(--text-main)]');

        return `
          <div ${!done ? `data-swipe-task-id="${escapeHTML(t.id)}"` : ''} class="${!done ? 'swipe-task-row ' : ''}py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${done ? 'opacity-60' : ''}">
            <div class="flex items-start gap-2.5 min-w-0">
              <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleTaskDoneQuick('${escapeHTML(t.id)}')"
                class="mt-0.5 w-4 h-4 accent-teal-600 rounded cursor-pointer shrink-0" />
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${exam ? 'bg-amber-500/15 text-amber-500' : 'surface-subtle text-muted'}">${escapeHTML(t.category || 'Tarefa')}</span>
                  <p class="text-xs sm:text-[13px] font-semibold ${done ? 'line-through text-muted' : ''}">${escapeHTML(t.title)}</p>
                </div>
                ${t.description ? `<p class="text-[11px] text-muted mt-0.5 truncate">${escapeHTML(t.description)}</p>` : ''}
                <p class="text-[11px] mt-1 tabular-nums ${dueCls}">
                  ${subjName ? `<span class="text-[var(--text-main)] font-medium">${escapeHTML(subjName)}</span> · ` : ''}${formatDateBR(t.dueDate)} · ${done ? 'Concluída' : escapeHTML(formatDueLabel(t.dueDate))}${subs.length ? ` · ${subsDone}/${subs.length} passos` : ''}
                </p>
              </div>
            </div>
            <div class="flex items-center justify-end gap-1.5 shrink-0 pl-6 sm:pl-0">
              <button type="button" onclick="cycleExtraTaskStatus('${escapeHTML(t.id)}')" title="Alternar status"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${statusBtnCls}">${statusLabel}</button>
              <button type="button" onclick="openTaskModal('${escapeHTML(t.id)}')" title="Editar detalhes e checklist"
                class="px-2.5 py-1 rounded-lg text-[11px] font-medium surface-subtle hover:border-teal-500/40 transition">Editar</button>
              <button type="button" onclick="deleteTask('${escapeHTML(t.id)}')" title="Remover"
                class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-xs text-muted hover:text-rose-500 hover:bg-rose-500/10 transition">✕</button>
            </div>
          </div>
        `;
      }).join('');
      attachSwipeToComplete(box);
    }

    function toggleAvaGradeCourse(courseId) {
      if (expandedAvaCourseIds.has(courseId)) expandedAvaCourseIds.delete(courseId);
      else expandedAvaCourseIds.add(courseId);
      renderAvaGradesSection();
    }

    function renderAvaGradesSection() {
      const listEl = document.getElementById('moodle-grades-list');
      const summaryEl = document.getElementById('moodle-grades-summary');
      if (!listEl) return;

      const allCourses = Array.isArray(state.avaGrades) ? state.avaGrades : [];
      const query = normalizeText(document.getElementById('moodle-grades-search')?.value || '');
      const hasAva = Boolean(getSessionToken('ava'));

      const filtered = allCourses.filter(c => {
        if (!query) return true;
        if (normalizeText(c.courseName + ' ' + c.shortName).includes(query)) return true;
        return Array.isArray(c.items) && c.items.some(it => normalizeText(it.title).includes(query));
      });

      const totalGradedItems = allCourses.reduce((acc, c) => acc + (c.items || []).filter(it => it.nota !== null).length, 0);
      if (summaryEl) {
        summaryEl.textContent = allCourses.length
          ? `${allCourses.length} disciplina(s) · ${totalGradedItems} nota(s) lançada(s)`
          : '';
      }

      if (!allCourses.length) {
        listEl.innerHTML = `
          <div class="py-10 px-4 text-center space-y-2.5">
            <p class="text-xs font-medium">Nenhuma nota do AVA carregada ainda.</p>
            <p class="text-[11px] text-muted max-w-md mx-auto leading-relaxed">
              ${hasAva
                ? 'Clique em "Atualizar notas" para buscar as notas e atividades avaliadas diretamente do seu Moodle (AVA).'
                : 'Entre com seu login do SUAP/AVA para puxar automaticamente suas notas de cada disciplina e atividade do Moodle.'}
            </p>
            <div class="pt-1">
              <button type="button" onclick="${hasAva ? 'syncAvaGradesToSubjects({ silent: false })' : "openConnectModal('ava')"}"
                class="px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">
                ${hasAva ? 'Puxar notas do AVA' : 'Conectar AVA'}
              </button>
            </div>
          </div>
        `;
        return;
      }

      if (!filtered.length) {
        listEl.innerHTML = `<p class="py-8 text-center text-xs text-muted">Nenhuma disciplina ou atividade do AVA encontrada para esse filtro.</p>`;
        return;
      }

      listEl.innerHTML = filtered.map(c => {
        const items = Array.isArray(c.items) ? c.items : [];
        const gradedItems = items.filter(it => it.nota !== null);
        const pendingItems = items.filter(it => it.nota === null);
        const sumGained = round2(gradedItems.reduce((acc, it) => acc + (Number(it.nota) || 0), 0));
        const sumMax = round2(gradedItems.reduce((acc, it) => acc + (Number(it.max) || 0), 0));
        const isOpen = expandedAvaCourseIds.has(c.courseId) || filtered.length <= 2 || Boolean(query);

        let totalBadge = '';
        if (c.courseTotal !== null) {
          totalBadge = `<span class="privacy-blur text-sm font-semibold tabular-nums text-emerald-500 whitespace-nowrap">+${formatCompactBR(c.courseTotal)}${c.courseMax !== null ? `<span class="text-muted font-normal text-xs">/${formatCompactBR(c.courseMax)}</span>` : ' pts'}</span>`;
        } else if (c.courseGradeText && c.courseGradeText !== '-') {
          totalBadge = `<span class="privacy-blur text-sm font-semibold tabular-nums text-emerald-500 whitespace-nowrap">${escapeHTML(c.courseGradeText)}</span>`;
        } else if (gradedItems.length > 0) {
          totalBadge = `<span class="privacy-blur text-sm font-semibold tabular-nums text-emerald-500 whitespace-nowrap">+${formatCompactBR(sumGained)}${sumMax > 0 ? `<span class="text-muted font-normal text-xs">/${formatCompactBR(sumMax)}</span>` : ' pts'}</span>`;
        } else {
          totalBadge = `<span class="text-xs text-muted whitespace-nowrap">Sem nota ainda</span>`;
        }

        const metaSummary = [
          gradedItems.length ? `${gradedItems.length} avaliada(s)` : 'Nenhuma avaliada ainda',
          pendingItems.length ? `${pendingItems.length} a lançar` : ''
        ].filter(Boolean).join(' · ');

        const rowsHtml = items.length ? items.map(it => {
          const scoreHtml = it.nota !== null
            ? `<span class="privacy-blur text-xs font-semibold tabular-nums ${it.nota > 0 ? 'text-emerald-500' : 'text-muted'} whitespace-nowrap">${it.nota > 0 ? '+' : ''}${formatCompactBR(it.nota)}${it.max !== null ? `<span class="text-muted font-normal">/${formatCompactBR(it.max)}</span>` : ' pts'}</span>`
            : `<span class="text-[11px] text-amber-500 font-medium tabular-nums whitespace-nowrap">A lançar${it.max !== null ? ` · vale ${formatCompactBR(it.max)}` : ''}</span>`;
          const subLine = [it.dateStr, it.feedback].filter(Boolean).join(' · ');
          return `
            <div class="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-hover)]/40 transition">
              <div class="min-w-0 flex-1">
                <p class="text-xs font-medium leading-snug truncate">${escapeHTML(it.title)}</p>
                ${subLine ? `<p class="text-[10px] text-muted mt-0.5 truncate">${escapeHTML(subLine)}</p>` : ''}
              </div>
              <div class="shrink-0">${scoreHtml}</div>
            </div>
          `;
        }).join('') : `
          <div class="px-3.5 py-3 text-[11px] text-muted">
            O professor disponibilizou apenas a nota geral desta disciplina no AVA.
          </div>
        `;

        return `
          <div class="rounded-xl border overflow-hidden surface-subtle/40" style="border-color: var(--border-subtle);">
            <div class="px-3.5 py-3 flex items-center justify-between gap-3">
              <button type="button" onclick="toggleAvaGradeCourse('${escapeHTML(c.courseId)}')" class="text-left min-w-0 flex-1 flex items-start gap-2 group">
                <span class="text-[10px] text-muted mt-1 transition-transform ${isOpen ? 'rotate-90' : ''}">▸</span>
                <div class="min-w-0 flex-1">
                  <p class="text-xs sm:text-[13px] font-semibold leading-snug group-hover:text-teal-500 transition truncate">${escapeHTML(c.courseName)}</p>
                  <p class="text-[11px] text-muted mt-0.5">${metaSummary}</p>
                </div>
              </button>
              <div class="shrink-0">
                ${totalBadge}
              </div>
            </div>
            ${isOpen ? `
              <div class="border-t divide-y divide-hairline bg-[var(--bg-card)]/60" style="border-color: var(--border-subtle);">
                ${rowsHtml}
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    }

    function renderMoodleTab() {
      renderMoodleDebtPanel();

      const tasksBtn = document.getElementById('moodle-subtab-tasks');
      const gradesBtn = document.getElementById('moodle-subtab-grades');
      const extraBtn = document.getElementById('moodle-subtab-extra');
      const tasksView = document.getElementById('moodle-view-tasks');
      const gradesView = document.getElementById('moodle-view-grades');
      const extraView = document.getElementById('moodle-view-extra');
      const gradesActions = document.getElementById('moodle-grades-actions');
      const isGrades = activeMoodleSubTab === 'grades';
      const isExtra = activeMoodleSubTab === 'extra';
      const isTasks = !isGrades && !isExtra;

      const gradedCoursesCount = (state.avaGrades || []).length;
      const pendingExtraCount = state.tasks.filter(t => t && t.source !== 'moodle' && t.status !== 'done').length;
      if (gradesBtn) {
        gradesBtn.textContent = gradedCoursesCount > 0 ? `Notas do AVA (${gradedCoursesCount})` : 'Notas do AVA';
      }
      if (extraBtn) {
        extraBtn.textContent = pendingExtraCount > 0 ? `Provas & Trabalhos (${pendingExtraCount})` : 'Provas & Trabalhos';
      }
      const btnCls = (active) => `px-3 py-1.5 rounded-lg text-xs transition ${active ? 'font-semibold bg-[var(--bg-card)] text-[var(--text-main)]' : 'font-medium text-muted hover:text-[var(--text-main)]'}`;
      if (tasksBtn) tasksBtn.className = btnCls(isTasks);
      if (gradesBtn) gradesBtn.className = btnCls(isGrades);
      if (extraBtn) extraBtn.className = btnCls(isExtra);

      if (tasksView) tasksView.classList.toggle('hidden', !isTasks);
      if (gradesView) gradesView.classList.toggle('hidden', !isGrades);
      if (extraView) extraView.classList.toggle('hidden', !isExtra);
      if (gradesActions) gradesActions.classList.toggle('hidden', !isGrades);

      if (isGrades) {
        renderAvaGradesSection();
        return;
      }
      if (isExtra) {
        renderExtraTasksSection();
        return;
      }

      const search = normalizeText(document.getElementById('moodle-search')?.value || '');
      const stFilter = document.getElementById('moodle-filter-status')?.value || 'pending';

      let list = state.tasks.filter(t => t.source === 'moodle');
      if (stFilter === 'pending') list = list.filter(isTaskPendingActive);
      if (stFilter === 'overdue') list = list.filter(t => isTaskPendingActive(t) && daysUntil(t.dueDate) < 0);
      if (stFilter === 'done') list = list.filter(t => t.status === 'done');
      if (stFilter === 'expired') list = list.filter(isMoodleExpiredOver7Days);
      if (search) list = list.filter(t => normalizeText(t.title + ' ' + t.description).includes(search));
      list.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

      const box = document.getElementById('moodle-list');
      if (!list.length) {
        box.innerHTML = `<p class="py-8 text-center text-xs text-muted">Nenhuma entrega do AVA neste filtro.</p>`;
        return;
      }

      box.innerHTML = list.map(t => {
        const done = t.status === 'done';
        const expired = isMoodleExpiredOver7Days(t);
        const diff = daysUntil(t.dueDate);
        const opts = ['<option value="">Vincular matéria...</option>'].concat(
          state.subjects.map(s => `<option value="${escapeHTML(s.id)}" ${t.subjectId === s.id ? 'selected' : ''}>${escapeHTML(s.name)}</option>`)
        ).join('');
        const statusText = done
          ? 'Concluída'
          : expired
            ? 'Encerrada (+7d)'
            : escapeHTML(formatDueLabel(t.dueDate));
        const statusCls = (!done && !expired && diff < 0) ? 'text-rose-500 font-medium' : (!done && !expired && diff <= 2 ? 'text-amber-500 font-medium' : 'text-muted');
        return `
          <div ${(!done && !expired) ? `data-swipe-task-id="${escapeHTML(t.id)}"` : ''} class="${(!done && !expired) ? 'swipe-task-row ' : ''}py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${(done || expired) ? 'opacity-60' : ''}">
            <div class="flex items-start gap-2.5 min-w-0">
              <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleTaskDoneQuick('${escapeHTML(t.id)}')"
                class="mt-0.5 w-4 h-4 accent-teal-600 rounded cursor-pointer shrink-0" />
              <div class="min-w-0">
                <p class="text-xs sm:text-[13px] font-semibold ${done ? 'line-through text-muted' : ''}">${escapeHTML(t.title)}</p>
                ${t.description ? `<p class="text-[11px] text-muted mt-0.5 truncate">${escapeHTML(t.description)}</p>` : ''}
                <p class="text-[11px] mt-1 tabular-nums ${statusCls}">
                  ${formatDateBR(t.dueDate)} · ${statusText}
                </p>
              </div>
            </div>
            <div class="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pl-6 sm:pl-0">
              <select onchange="linkMoodleSubject('${escapeHTML(t.id)}', this.value)"
                class="px-2.5 py-1.5 rounded-lg text-[11px] surface-subtle outline-none flex-1 sm:flex-none max-w-[190px]">
                ${opts}
              </select>
              <button type="button" onclick="deleteTask('${escapeHTML(t.id)}')" title="Remover entrega"
                class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-xs text-muted hover:text-rose-500 hover:bg-rose-500/10 transition">✕</button>
            </div>
          </div>
        `;
      }).join('');
      attachSwipeToComplete(box);
    }

    /* =========================================================================
       9. EDIÇÃO RÁPIDA DE TAREFAS (MOODLE / ENTREGAS)
       ========================================================================= */

    function openTaskModal(taskId) {
      const t = state.tasks.find(x => x.id === taskId);
      if (!t) return;
      document.getElementById('edit-task-id').value = t.id;
      document.getElementById('edit-task-title').value = t.title;
      document.getElementById('edit-task-category').value = t.category;
      document.getElementById('edit-task-date').value = t.dueDate;
      document.getElementById('edit-task-priority').value = t.priority;
      document.getElementById('edit-task-status').value = t.status;
      document.getElementById('edit-task-subject').value = t.subjectId || '';
      document.getElementById('edit-task-desc').value = t.description || '';
      bindTaskSubjectSuggestion('edit', Boolean(t.subjectId));
      modalSubtasksDraft = t.subtasks.map(s => ({ ...s }));
      renderModalSubtasksDraft();
      openModal('modal-task');
    }

    function renderModalSubtasksDraft() {
      const box = document.getElementById('edit-task-subtasks-list');
      box.innerHTML = modalSubtasksDraft.length
        ? modalSubtasksDraft.map((sb, i) => `
            <div class="flex items-center justify-between gap-2">
              <label class="flex items-center gap-2 cursor-pointer min-w-0">
                <input type="checkbox" ${sb.done ? 'checked' : ''} onchange="modalSubtasksDraft[${i}].done = this.checked; renderModalSubtasksDraft();" class="accent-indigo-600" />
                <span class="${sb.done ? 'line-through text-muted' : ''} truncate">${escapeHTML(sb.text)}</span>
              </label>
              <button type="button" onclick="modalSubtasksDraft.splice(${i}, 1); renderModalSubtasksDraft();" class="text-rose-500 px-1">✕</button>
            </div>
          `).join('')
        : '<p class="text-[11px] text-muted">Nenhum passo adicionado.</p>';
    }

    function addSubtaskInModal() {
      const inp = document.getElementById('edit-task-new-sub');
      const text = inp.value.trim();
      if (!text) return;
      modalSubtasksDraft.push({ id: uid(), text, done: false });
      inp.value = '';
      renderModalSubtasksDraft();
    }

    function saveTaskModalForm(ev) {
      ev.preventDefault();
      const id = document.getElementById('edit-task-id').value;
      const t = state.tasks.find(x => x.id === id);
      if (!t) return;
      t.title = document.getElementById('edit-task-title').value.trim() || t.title;
      t.category = document.getElementById('edit-task-category').value;
      t.dueDate = document.getElementById('edit-task-date').value || t.dueDate;
      t.priority = document.getElementById('edit-task-priority').value;
      const nextStatus = document.getElementById('edit-task-status').value;
      if (t.status !== nextStatus) taskCompletionUndo.delete(t);
      t.status = nextStatus;
      t.subjectId = document.getElementById('edit-task-subject').value;
      t.description = document.getElementById('edit-task-desc').value.trim();
      t.subtasks = modalSubtasksDraft.map(s => ({ ...s }));
      saveState();
      closeModal('modal-task');
      renderAll();
      showToast('Tarefa atualizada!', 'success');
    }

    /* =========================================================================
       10. CONFIGURAÇÕES E BACKUP (.JSON)
       ========================================================================= */
    async function renderStorageHealthBox() {
      const box = document.getElementById('storage-health-box');
      if (!box) return;
      let usageBytes = (SafeStorage.get(STORAGE_KEY) || '').length * 2;
      let quotaBytes = 0;
      let persisted = false;
      try {
        if (navigator.storage && typeof navigator.storage.estimate === 'function') {
          const est = await navigator.storage.estimate();
          if (est && Number(est.usage) > 0) usageBytes = Number(est.usage);
          if (est && Number(est.quota) > 0) quotaBytes = Number(est.quota);
        }
        if (navigator.storage && typeof navigator.storage.persisted === 'function') {
          persisted = await navigator.storage.persisted();
        }
      } catch (_) {}
      const fmtBytes = b => {
        if (!b || b <= 0) return '0 KB';
        if (b < 1024 * 1024) return `${(b / 1024).toFixed(1).replace('.', ',')} KB`;
        if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
        return `${(b / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
      };
      const pctUsed = quotaBytes > 0 ? Math.min(100, (usageBytes / quotaBytes) * 100) : 0;
      const cloudActive = Boolean(typeof currentCloudUser !== 'undefined' && currentCloudUser);
      const edits = Number(state.editsSinceBackup) || 0;
      const needsBackupHint = !cloudActive && edits >= 20;
      const lastBkpText = state.lastBackupAt
        ? `Último backup: ${new Date(state.lastBackupAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
        : 'Nenhum backup .json exportado neste aparelho';

      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="font-extrabold">Proteção e Armazenamento Offline</p>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${persisted ? 'bg-emerald-500/15 text-emerald-500' : 'surface-card text-muted'}">
            ${persisted ? 'Blindado contra limpeza ✓' : 'Padrão do navegador'}
          </span>
        </div>
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[11px] text-muted tabular-nums">
            <span>Uso offline (notas, PDFs e vídeos): <strong class="text-[var(--text-main)]">${fmtBytes(usageBytes)}</strong>${quotaBytes > 0 ? ` de ${fmtBytes(quotaBytes)}` : ''}</span>
            ${quotaBytes > 0 ? `<span>${pctUsed < 0.1 ? '<0,1' : pctUsed.toFixed(1).replace('.', ',')}%</span>` : ''}
          </div>
          ${quotaBytes > 0 ? `<div class="h-1.5 rounded-full surface-card overflow-hidden"><div class="h-full bg-teal-500 rounded-full" style="width:${Math.max(2, pctUsed).toFixed(1)}%"></div></div>` : ''}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <span class="${needsBackupHint ? 'text-amber-500 font-semibold' : 'text-muted'}">
            ${needsBackupHint ? `⚠ ${edits} alterações locais sem backup — exporte um .json ou ative o Sync Google` : escapeHTML(lastBkpText)}
          </span>
          ${(!persisted && navigator.storage && typeof navigator.storage.persist === 'function')
            ? `<button type="button" onclick="requestPersistentBrowserStorage()" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition">Blindar dados offline</button>`
            : ''}
        </div>
      `;
    }

    async function requestPersistentBrowserStorage() {
      if (!navigator.storage || typeof navigator.storage.persist !== 'function') {
        showToast('Seu navegador gerencia a persistência automaticamente.', 'info');
        return;
      }
      try {
        const granted = await navigator.storage.persist();
        await renderStorageHealthBox();
        if (granted) {
          showToast('Armazenamento offline blindado contra limpeza automática!', 'success');
        } else {
          showToast('Dica: instale o app na tela inicial para o navegador liberar blindagem permanente.', 'info');
        }
      } catch (_) {
        showToast('Não foi possível solicitar persistência neste navegador.', 'warn');
      }
    }

    function openSettingsModal() {
      document.getElementById('cfg-stages').value = String(state.config.stages);
      document.getElementById('cfg-meta').value = state.config.meta;
      document.getElementById('cfg-abs-limit').value = state.config.absenceLimit;
      document.getElementById('cfg-suap-url').value = state.config.suapUrl;
      document.getElementById('cfg-moodle-url').value = state.config.moodleUrl;
      document.getElementById('cfg-relay-url').value = state.config.relayUrl || '';
      syncAppearanceControlsUI();
      renderStorageHealthBox();
      openModal('modal-settings');
    }

    function saveSettingsForm(ev) {
      ev.preventDefault();
      const suapCand = normalizeUrl(document.getElementById('cfg-suap-url').value, 'https://suap.ifmg.edu.br/accounts/login/?next=/');
      const moodleCand = normalizeUrl(document.getElementById('cfg-moodle-url').value, 'https://ava.betim.ifmg.edu.br/moodle/');
      const rawRelay = document.getElementById('cfg-relay-url').value.trim().replace(/\/+$/, '');
      const relayCand = rawRelay ? normalizeUrl(rawRelay, '') : '';

      if (!isTrustedIfmgUrl(suapCand)) {
        showToast('URL do SUAP bloqueada: use apenas endereço HTTPS oficial em *.ifmg.edu.br.', 'error');
        return;
      }
      if (!isTrustedIfmgUrl(moodleCand)) {
        showToast('URL do Moodle bloqueada: use apenas endereço HTTPS oficial em *.ifmg.edu.br.', 'error');
        return;
      }
      if (relayCand && !isValidRelayUrl(relayCand)) {
        showToast('Relay inválido: informe um endereço HTTPS confiável ou localhost.', 'error');
        return;
      }

      state.config.stages = Number(document.getElementById('cfg-stages').value) === 4 ? 4 : 3;
      state.config.meta = Math.max(1, Number(document.getElementById('cfg-meta').value) || 60);
      state.config.absenceLimit = Math.max(1, Number(document.getElementById('cfg-abs-limit').value) || 25);
      state.config.suapUrl = suapCand;
      state.config.moodleUrl = moodleCand;
      state.config.relayUrl = relayCand;
      saveState();
      closeModal('modal-settings');
      renderAll();
      showToast('Configurações salvas!', 'success');
    }

    function exportBackupJson() {
      state.lastBackupAt = new Date().toISOString();
      state.editsSinceBackup = 0;
      saveState({ skipEditCounter: true });
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `radar-do-estudante-backup-${toLocalISO(new Date())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      renderStorageHealthBox();
      showToast('Backup exportado!', 'success');
    }

    function importBackupJson(ev) {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = e => {
        try {
          state = normalizeState(JSON.parse(e.target.result));
          saveState();
          closeModal('modal-settings');
          switchTab(state.activeTab);
          showToast('Backup restaurado com sucesso!', 'success');
        } catch (err) {
          showToast('Arquivo JSON inválido.', 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
      ev.target.value = '';
    }

    /* =========================================================================
       10.2 GRADE HORÁRIA SEMANAL (HORÁRIOS DE AULA)
       ========================================================================= */
    let selectedScheduleDay = (() => {
      const d = new Date().getDay();
      return d >= 1 && d <= 6 ? d : 1;
    })();

    function findLinkedSubjectForSlot(slot) {
      if (!slot) return null;
      if (slot.subjectId) {
        const direct = state.subjects.find(s => s.id === slot.subjectId);
        if (direct) return direct;
      }
      const norm = String(slot.subject || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (!norm) return null;
      return state.subjects.find(s => {
        const sn = String(s.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        return sn === norm || (norm.length >= 4 && (sn.includes(norm) || norm.includes(sn)));
      }) || null;
    }

    function getDayLabelById(dayId) {
      return SCHEDULE_DAYS.find(d => d.id === dayId)?.label || 'Segunda-feira';
    }

    function computeSlotClassPeriods(slot) {
      if (!slot) return 1;
      const st = parseTimeToMinutes(slot.start);
      const en = parseTimeToMinutes(slot.end);
      if (st === null || en === null || en <= st) return 1;
      const dur = en - st;
      const unit = (typeof getActiveBellPreset === 'function' && getActiveBellPreset()?.duration) || 50;
      return Math.max(1, Math.min(6, Math.round(dur / unit)));
    }

    function markAbsenceFromClassSlot(slotId) {
      const slot = (state.schedule || []).find(s => s.id === slotId);
      if (!slot) return;
      const linked = findLinkedSubjectForSlot(slot);
      if (!linked) {
        showToast('Vincule esta aula a uma matéria do Boletim (Editar aula → Vincular ao Boletim) para somar faltas.', 'warn', {
          actionLabel: 'Vincular',
          onAction: () => openScheduleSlotModal(slot.id)
        });
        return;
      }
      if (!linked.meta || typeof linked.meta !== 'object') linked.meta = normalizeSubjectMeta({});
      const todayISO = toLocalISO(new Date());
      const alreadyMarked = slot.lastAbsenceMarkedISO === todayISO;
      const periods = alreadyMarked ? (slot.lastAbsencePeriods || computeSlotClassPeriods(slot)) : computeSlotClassPeriods(slot);
      const absBefore = computeSubjectAbsenceMargin(linked);
      const curFaltas = absBefore.curFaltas !== null ? absBefore.curFaltas : (Number(linked.meta.faltasTotal) || 0);
      const delta = alreadyMarked ? -periods : periods;
      const nextFaltas = Math.max(0, curFaltas + delta);

      linked.meta.faltasTotal = nextFaltas;
      if (absBefore.hasTotal && absBefore.totalAulas > 0) {
        linked.meta.freqPct = Math.max(0, Math.min(100, Math.round(((absBefore.totalAulas - nextFaltas) / absBefore.totalAulas) * 10000) / 100));
      }
      slot.lastAbsenceMarkedISO = alreadyMarked ? '' : todayISO;
      slot.lastAbsencePeriods = alreadyMarked ? 0 : periods;

      hapticTap(12);
      saveState();
      renderAll();

      if (alreadyMarked) {
        showToast(`Falta desfeita em ${linked.name} (${nextFaltas} falta${nextFaltas === 1 ? '' : 's'}).`, 'info');
      } else {
        const absAfter = computeSubjectAbsenceMargin(linked);
        const marginInfo = absAfter.hasTotal
          ? (absAfter.exceeded ? ' · limite estourado!' : ` · restam ${absAfter.remaining} de margem`)
          : '';
        showToast(`+${periods} falta${periods === 1 ? '' : 's'} em ${linked.name} (total: ${nextFaltas}${marginInfo}).`, absAfter.exceeded ? 'error' : 'warn', {
          actionLabel: 'Desfazer',
          onAction: () => markAbsenceFromClassSlot(slot.id)
        });
      }
    }

    function toggleOverviewTodayPanel() {
      state.overviewTodayExpanded = !state.overviewTodayExpanded;
      saveState({ skipEditCounter: true });
      renderOverviewTodayPanel();
    }

    function addOverviewChecklistItem(ev) {
      ev.preventDefault();
      const inp = document.getElementById('overview-checklist-input');
      const text = String(inp?.value || '').trim();
      if (!text) return;
      state.dailyChecklist = state.dailyChecklist || [];
      state.dailyChecklist.unshift({ id: safeId(), text: text.slice(0, 140), done: false, dateISO: toLocalISO(new Date()) });
      saveState();
      renderOverviewTodayPanel();
      if (state.activeTab === 'options') {
        updateOptionsMenuMeta();
        if (activeToolPanel === 'today') renderActiveToolPanel();
      }
      setTimeout(() => document.getElementById('overview-checklist-input')?.focus(), 20);
    }

    function renderOverviewTodayPanel(nowDate = new Date()) {
      const box = document.getElementById('overview-today-panel');
      if (!box) return;
      const digest = buildTodayDigest(state, nowDate);
      const hasContent = digest.todayClasses.length > 0 || digest.checklist.length > 0 || (state.schedule || []).length > 0;
      if (!hasContent) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }
      box.classList.remove('hidden');
      const expanded = state.overviewTodayExpanded !== false;
      const todayISO = digest.todayISO;

      const classesRows = digest.todayClasses.length
        ? digest.todayClasses.map(sl => {
            const markedToday = sl.lastAbsenceMarkedISO === todayISO;
            const periods = markedToday ? (sl.lastAbsencePeriods || computeSlotClassPeriods(sl)) : computeSlotClassPeriods(sl);
            const linked = findLinkedSubjectForSlot(sl);
            const phaseDot = sl.phase === 'ongoing'
              ? 'bg-emerald-500 animate-pulse'
              : (sl.phase === 'done' ? 'bg-slate-400' : 'bg-teal-500');
            return `
              <div class="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5 ${sl.phase === 'done' && !markedToday ? 'opacity-70' : ''}">
                <div class="flex items-start gap-2 min-w-0">
                  <span class="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${phaseDot}"></span>
                  <div class="min-w-0">
                    <p class="text-xs font-semibold truncate">${escapeHTML(sl.subject)}</p>
                    <p class="text-[11px] text-muted font-mono tabular-nums truncate">
                      ${escapeHTML(sl.start)}–${escapeHTML(sl.end)}${sl.room ? ` · ${escapeHTML(sl.room)}` : ''}
                    </p>
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${linked ? `<button type="button" onclick="openStudyForSubject('${escapeHTML(linked.id)}')" class="px-2 py-1 rounded-lg text-[10px] font-semibold text-teal-500 hover:bg-teal-500/10 transition">Estudar</button>` : ''}
                  <button type="button" onclick="markAbsenceFromClassSlot('${escapeHTML(sl.id)}')"
                    title="${markedToday ? 'Clique para desfazer a falta registrada hoje' : `Registrar +${periods} falta(s) nesta aula`}"
                    class="px-2 py-1 rounded-lg text-[10px] font-bold transition tabular-nums ${markedToday ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30' : 'surface-subtle text-muted hover:text-rose-500 hover:border-rose-500/35'}">
                    ${markedToday ? `Faltei (+${periods}) ↺` : `Faltei (+${periods})`}
                  </button>
                </div>
              </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-2">Sem aulas hoje na grade.</p>`;

      const checklistRows = digest.checklist.slice(0, 6).map(item => `
        <div class="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
          <label class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
            <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleDailyChecklistItem('${escapeHTML(item.id)}')"
              class="w-3.5 h-3.5 accent-teal-600 rounded shrink-0" />
            <span class="text-xs truncate ${item.done ? 'line-through text-muted' : ''}">${escapeHTML(item.text)}</span>
          </label>
          <button type="button" onclick="deleteDailyChecklistItem('${escapeHTML(item.id)}')" aria-label="Remover meta"
            class="text-[11px] text-muted hover:text-rose-500 px-1">✕</button>
        </div>`).join('');

      box.innerHTML = `
        <div class="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <button type="button" onclick="toggleOverviewTodayPanel()" class="flex items-center gap-2 text-left min-w-0 group">
              <span class="text-[10px] text-muted transition-transform ${expanded ? 'rotate-90' : ''}">▸</span>
              <h2 class="text-sm font-semibold tracking-tight group-hover:text-teal-500 transition">Hoje</h2>
              <span class="text-xs text-muted font-mono tabular-nums truncate">
                ${digest.todayClasses.length} aula${digest.todayClasses.length === 1 ? '' : 's'} · ${digest.doneChecklistCount}/${digest.totalChecklistCount} metas
              </span>
            </button>
            <button type="button" onclick="openToolPanel('today')" class="text-[11px] font-medium text-muted hover:text-teal-500 transition shrink-0">
              Modo Hoje →
            </button>
          </div>
          ${expanded ? `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1 border-t" style="border-color: var(--border-subtle);">
              <div class="lg:col-span-7 space-y-1.5">
                <p class="text-[11px] font-semibold text-muted">Aulas de hoje (toque em Faltei se faltar)</p>
                <div class="divide-y divide-hairline">${classesRows}</div>
              </div>
              <div class="lg:col-span-5 space-y-2">
                <p class="text-[11px] font-semibold text-muted">Checklist rápido do dia</p>
                <form onsubmit="addOverviewChecklistItem(event)" class="flex items-center gap-1.5">
                  <input id="overview-checklist-input" type="text" maxlength="140" placeholder="Adicionar meta para hoje..."
                    class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
                  <button type="submit" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition shrink-0">+</button>
                </form>
                ${checklistRows ? `<div class="divide-y divide-hairline">${checklistRows}</div>` : `<p class="text-[11px] text-muted">Nenhuma meta rápida anotada hoje.</p>`}
              </div>
            </div>
          ` : ''}
        </div>`;
    }

    function renderOverviewScheduleStrip(nowDate = new Date()) {
      const box = document.getElementById('overview-schedule-strip');
      if (!box) return;
      const slots = state.schedule || [];
      const todayISO = toLocalISO(nowDate);
      const todayHoliday = getHolidayForDate(state.holidays, todayISO);
      const nextHoliday = getNextHoliday(state.holidays, nowDate);
      const intensity = computeWeekIntensity(state.tasks, nowDate);

      let leftHtml = '';
      if (todayHoliday) {
        leftHtml = `
          <button type="button" onclick="openHolidaysInSchedule()" class="min-w-0 text-left truncate hover:text-teal-500 transition">
            <span class="font-semibold text-teal-500">Feriado hoje</span>
            <span class="text-muted"> · ${escapeHTML(todayHoliday.name)}</span>
          </button>`;
      } else if (slots.length) {
        const st = getScheduleLiveStatus(slots, nowDate);
        if (st.mode === 'ongoing') {
          const cur = st.current;
          const typeTag = cur.classType && cur.classType !== 'teorica' ? ` · ${CLASS_TYPE_LABELS[cur.classType] || ''}` : '';
          leftHtml = `
            <button type="button" onclick="switchTab('schedule')" class="min-w-0 text-left truncate hover:text-teal-500 transition">
              <span class="font-semibold text-emerald-500">Aula agora</span>
              <span> · ${escapeHTML(cur.subject)}</span><span class="text-muted">${cur.room ? ` · ${escapeHTML(cur.room)}` : ''}${escapeHTML(typeTag)} · faltam ${formatDurationBR(st.minutesLeft)}</span>
            </button>`;
        } else if (st.mode === 'upcoming_today') {
          const nx = st.next;
          leftHtml = `
            <button type="button" onclick="switchTab('schedule')" class="min-w-0 text-left truncate hover:text-teal-500 transition">
              <span class="font-semibold">Próxima aula</span>
              <span class="text-muted"> · ${escapeHTML(nx.subject)} às ${escapeHTML(nx.start)}${nx.room ? ` · ${escapeHTML(nx.room)}` : ''}</span>
            </button>`;
        } else if (st.next) {
          const nx = st.next;
          const dayText = st.nextDayDiff === 1 ? 'Amanhã' : getDayLabelById(nx.day);
          leftHtml = `
            <button type="button" onclick="switchTab('schedule')" class="min-w-0 text-left truncate hover:text-teal-500 transition">
              <span class="text-muted">Próxima aula: </span><span>${escapeHTML(dayText)} ${escapeHTML(nx.start)} · ${escapeHTML(nx.subject)}</span>
            </button>`;
        }
      }

      const rightParts = [];
      const countSuffix = intensity.count > 0 ? ` (${intensity.count})` : '';
      rightParts.push(`<span class="${intensity.toneClass} font-medium whitespace-nowrap">${escapeHTML(intensity.label)}${escapeHTML(countSuffix)}</span>`);
      if (nextHoliday && !todayHoliday) {
        const d = nextHoliday.daysUntil;
        const whenText = d === 1 ? 'amanhã' : `em ${d}d`;
        rightParts.push(`<button type="button" onclick="openHolidaysInSchedule()" class="text-muted hover:text-teal-500 transition whitespace-nowrap" title="${escapeHTML(nextHoliday.holiday.name)} (${formatDateBR(nextHoliday.holiday.dateISO)})">Próx. feriado ${whenText} · ${escapeHTML(nextHoliday.holiday.name)}</button>`);
      }

      if (!leftHtml && !rightParts.length) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }

      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="surface-card rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          ${leftHtml || `<button type="button" onclick="switchTab('schedule')" class="text-muted hover:text-teal-500 transition">Sem aulas na grade</button>`}
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] shrink-0">
            ${rightParts.join('<span class="text-muted opacity-40" aria-hidden="true">·</span>')}
          </div>
        </div>`;
    }

    let selectedCalendarMonthOffset = 0;
    let selectedCalendarDateISO = toLocalISO(new Date());

    function setScheduleViewMode(mode) {
      state.scheduleViewMode = ['week', 'day', 'month'].includes(mode) ? mode : 'week';
      saveState();
      renderScheduleTab();
    }

    function shiftCalendarMonth(delta) {
      if (delta === 0) {
        selectedCalendarMonthOffset = 0;
        selectedCalendarDateISO = toLocalISO(new Date());
      } else {
        selectedCalendarMonthOffset = Math.max(-24, Math.min(24, selectedCalendarMonthOffset + (Number(delta) || 0)));
        const base = new Date();
        const target = new Date(base.getFullYear(), base.getMonth() + selectedCalendarMonthOffset, 1, 12, 0, 0);
        selectedCalendarDateISO = toLocalISO(target);
      }
      hapticTap(6);
      renderScheduleTab();
    }

    function selectCalendarDate(dateISO) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return;
      selectedCalendarDateISO = String(dateISO);
      hapticTap(6);
      renderScheduleTab();
    }

    function openQuickAddModalForDate(dateISO) {
      openQuickAddModal('task');
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) {
        const inp = document.getElementById('qa-task-date');
        if (inp) inp.value = String(dateISO);
      }
    }

    function getWeekDayDateISO(nowDate, dayId) {
      const jsDay = nowDate.getDay(); // 0=Dom..6=Sáb
      const mondayOffset = jsDay === 0 ? -6 : (1 - jsDay);
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + mondayOffset + (Number(dayId) - 1), 12, 0, 0);
      return toLocalISO(d);
    }

    function renderMonthlyAcademicCalendarHTML(nowDate = new Date()) {
      const todayISO = toLocalISO(nowDate);
      const viewDate = new Date(nowDate.getFullYear(), nowDate.getMonth() + selectedCalendarMonthOffset, 1, 12, 0, 0);
      const year = viewDate.getFullYear();
      const month = viewDate.getMonth();
      const monthTitleRaw = viewDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      const monthTitle = monthTitleRaw.charAt(0).toUpperCase() + monthTitleRaw.slice(1);

      const firstOfMonth = new Date(year, month, 1, 12, 0, 0);
      const daysInMonth = new Date(year, month + 1, 0, 12, 0, 0).getDate();
      // Semana começando em Segunda (0=Seg .. 6=Dom)
      const startPad = (firstOfMonth.getDay() + 6) % 7;

      const tasksByDate = new Map();
      for (const t of (state.tasks || [])) {
        if (!t || !t.dueDate || isMoodleExpiredOver7Days(t)) continue;
        const arr = tasksByDate.get(t.dueDate) || [];
        arr.push(t);
        tasksByDate.set(t.dueDate, arr);
      }

      const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
      if (!selectedCalendarDateISO || !selectedCalendarDateISO.startsWith(monthPrefix)) {
        selectedCalendarDateISO = todayISO.startsWith(monthPrefix) ? todayISO : `${monthPrefix}01`;
      }

      const cells = [];
      for (let i = 0; i < startPad; i++) {
        cells.push(`<div class="min-h-[60px] sm:min-h-[78px] rounded-xl opacity-25 surface-subtle"></div>`);
      }

      for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
        const iso = `${monthPrefix}${String(dayNum).padStart(2, '0')}`;
        const isToday = iso === todayISO;
        const isSelected = iso === selectedCalendarDateISO;
        const hol = getHolidayForDate(state.holidays, iso);
        const dayTasks = tasksByDate.get(iso) || [];
        const pendingDayTasks = dayTasks.filter(t => t.status !== 'done');
        const hasExam = pendingDayTasks.some(isExamTask);
        const hasAva = pendingDayTasks.some(t => t.source === 'moodle');
        const hasExtra = pendingDayTasks.some(t => t.source !== 'moodle' && !isExamTask(t));

        const pills = [];
        if (hol) {
          pills.push(`<span class="block truncate px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/15 text-rose-500">${escapeHTML(hol.name)}</span>`);
        }
        for (const t of pendingDayTasks.slice(0, hol ? 1 : 2)) {
          const exam = isExamTask(t);
          const cls = exam
            ? 'bg-amber-500/15 text-amber-500 font-bold'
            : (t.source === 'moodle' ? 'bg-sky-500/15 text-sky-500 font-semibold' : 'bg-teal-500/15 text-teal-500 font-semibold');
          pills.push(`<span class="hidden sm:block truncate px-1.5 py-0.5 rounded text-[9px] ${cls}">${escapeHTML(t.title)}</span>`);
        }
        if (pendingDayTasks.length > (hol ? 1 : 2)) {
          pills.push(`<span class="hidden sm:block text-[9px] font-mono text-muted px-1">+${pendingDayTasks.length - (hol ? 1 : 2)}</span>`);
        }

        const mobileDots = [
          hol ? '<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>' : '',
          hasExam ? '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>' : '',
          hasAva ? '<span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>' : '',
          hasExtra ? '<span class="w-1.5 h-1.5 rounded-full bg-teal-500"></span>' : ''
        ].filter(Boolean).join('');

        const borderCls = isSelected
          ? 'ring-2 ring-teal-500 bg-teal-500/[0.08]'
          : (isToday ? 'border border-emerald-500/60' : (hol ? 'border border-rose-500/25' : ''));

        cells.push(`
          <button type="button" onclick="selectCalendarDate('${iso}')"
            class="min-h-[60px] sm:min-h-[78px] p-1.5 sm:p-2 rounded-xl surface-subtle hover:border-teal-500/45 transition text-left flex flex-col justify-between ${borderCls}">
            <div class="flex items-center justify-between gap-1 w-full">
              <span class="text-xs font-bold tabular-nums ${isToday ? 'px-1.5 py-0.5 rounded-md bg-emerald-500 text-white' : (hol ? 'text-rose-500' : '')}">${dayNum}</span>
              ${pendingDayTasks.length ? `<span class="sm:hidden text-[9px] font-mono text-muted">${pendingDayTasks.length}</span>` : ''}
            </div>
            <div class="space-y-0.5 w-full overflow-hidden">
              ${pills.join('')}
              ${mobileDots ? `<div class="flex sm:hidden items-center gap-1 pt-1">${mobileDots}</div>` : ''}
            </div>
          </button>`);
      }

      // Detalhes do dia selecionado
      const [sy, sm, sd] = selectedCalendarDateISO.split('-').map(Number);
      const selDateObj = new Date(sy, (sm || 1) - 1, sd || 1, 12, 0, 0);
      const selJsDay = selDateObj.getDay();
      const selHoliday = getHolidayForDate(state.holidays, selectedCalendarDateISO);
      const selTasks = (tasksByDate.get(selectedCalendarDateISO) || []).slice().sort((a, b) => (a.status === 'done') - (b.status === 'done'));
      const selClasses = selHoliday ? [] : sortScheduleSlots(state.schedule || []).filter(s => Number(s.day) === selJsDay);
      const selStage = (IFMG_BETIM_CALENDAR_2026.stages || []).find(st => selectedCalendarDateISO >= st.startISO && selectedCalendarDateISO <= st.endISO);
      const selLabelRaw = selDateObj.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
      const selLabel = selLabelRaw.charAt(0).toUpperCase() + selLabelRaw.slice(1);

      return `
        <div class="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-sm sm:text-base font-extrabold">${escapeHTML(monthTitle)}</h3>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted mt-0.5">
                <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-500"></span>Prova</span>
                <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-sky-500"></span>AVA</span>
                <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-teal-500"></span>Trabalho</span>
                <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Feriado/Recesso</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="shiftCalendarMonth(-1)" aria-label="Mês anterior" class="px-2.5 py-1.5 rounded-lg text-xs font-bold surface-subtle hover:border-teal-500/40 transition">◀</button>
              <button type="button" onclick="shiftCalendarMonth(0)" class="px-3 py-1.5 rounded-lg text-xs font-semibold surface-subtle hover:border-teal-500/40 transition">Hoje</button>
              <button type="button" onclick="shiftCalendarMonth(1)" aria-label="Próximo mês" class="px-2.5 py-1.5 rounded-lg text-xs font-bold surface-subtle hover:border-teal-500/40 transition">▶</button>
            </div>
          </div>

          <div class="grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold uppercase tracking-wide text-muted">
            <span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span>
          </div>
          <div class="grid grid-cols-7 gap-1.5">
            ${cells.join('')}
          </div>

          <div class="p-3.5 sm:p-4 rounded-xl surface-subtle space-y-3 border" style="border-color: var(--border-subtle);">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="text-xs sm:text-sm font-bold">${escapeHTML(selLabel)}</p>
                ${selStage ? `<p class="text-[11px] text-teal-500 font-medium">${escapeHTML(selStage.label)} letiva · IFMG</p>` : ''}
              </div>
              <button type="button" onclick="openQuickAddModalForDate('${selectedCalendarDateISO}')"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">
                + Prova / Entrega neste dia
              </button>
            </div>

            ${selHoliday ? `
              <div class="px-3 py-2 rounded-lg bg-rose-500/15 text-rose-500 text-xs font-semibold">
                🏖 Feriado / Recesso Acadêmico: ${escapeHTML(selHoliday.name)} (sem aulas regulares)
              </div>` : ''}

            ${selTasks.length ? `
              <div class="space-y-1.5">
                <p class="text-[11px] font-semibold text-muted">Provas e entregas do dia (${selTasks.length})</p>
                <div class="divide-y divide-hairline">
                  ${selTasks.map(t => {
                    const done = t.status === 'done';
                    const exam = isExamTask(t);
                    const subjName = getSubjectNameById(t.subjectId);
                    return `
                      <div class="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5 ${done ? 'opacity-60' : ''}">
                        <label class="flex items-center gap-2 min-w-0 cursor-pointer">
                          <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleTaskDoneQuick('${escapeHTML(t.id)}')" class="accent-teal-600 rounded shrink-0" />
                          <span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${exam ? 'bg-amber-500/15 text-amber-500' : (t.source === 'moodle' ? 'bg-sky-500/15 text-sky-500' : 'surface-card text-muted')}">
                            ${escapeHTML(t.source === 'moodle' ? 'AVA' : (t.category || 'Tarefa'))}
                          </span>
                          <span class="text-xs font-semibold truncate ${done ? 'line-through text-muted' : ''}">${escapeHTML(t.title)}${subjName ? ` <span class="font-normal text-muted">· ${escapeHTML(subjName)}</span>` : ''}</span>
                        </label>
                        <button type="button" onclick="openTaskModal('${escapeHTML(t.id)}')" class="text-[11px] text-muted hover:text-teal-500 shrink-0">Editar</button>
                      </div>`;
                  }).join('')}
                </div>
              </div>` : `<p class="text-xs text-muted">Nenhuma prova ou entrega marcada para esta data.</p>`}

            ${selClasses.length ? `
              <div class="pt-2 border-t space-y-1" style="border-color: var(--border-subtle);">
                <p class="text-[11px] font-semibold text-muted">Aulas regulares de ${escapeHTML(getDayLabelById(selJsDay))} (${selClasses.length})</p>
                <div class="flex flex-wrap gap-1.5">
                  ${selClasses.map(c => `<span class="px-2.5 py-1 rounded-lg surface-card text-[11px] font-medium tabular-nums">${escapeHTML(c.start)}–${escapeHTML(c.end)} · <strong>${escapeHTML(c.subject)}</strong>${c.room ? ` (${escapeHTML(c.room)})` : ''}</span>`).join('')}
                </div>
              </div>` : ''}
          </div>
        </div>`;
    }

    function selectScheduleDay(dayId) {
      const n = Number(dayId);
      if (n >= 1 && n <= 6) {
        selectedScheduleDay = n;
        renderScheduleTab();
      }
    }

    function renderScheduleSlotCard(slot, { liveStatus, isOverlap, expanded = false }) {
      const col = SCHEDULE_COLOR_STYLES[slot.color] || SCHEDULE_COLOR_STYLES.teal;
      const isOngoing = liveStatus.mode === 'ongoing' && liveStatus.current?.id === slot.id;
      const isNext = (liveStatus.mode === 'upcoming_today' || liveStatus.mode === 'next_week') && liveStatus.next?.id === slot.id;
      const linked = findLinkedSubjectForSlot(slot);
      const linkedTotal = linked ? getSubjectTotal(linked) : null;
      const linkedApproved = linkedTotal !== null && linkedTotal >= state.config.meta;
      const nowD = new Date();
      const isTodaySlot = Number(slot.day) === nowD.getDay();
      const markedToday = isTodaySlot && slot.lastAbsenceMarkedISO === toLocalISO(nowD);
      const slotPeriods = markedToday ? (slot.lastAbsencePeriods || computeSlotClassPeriods(slot)) : computeSlotClassPeriods(slot);

      const durMins = Math.max(0, (parseTimeToMinutes(slot.end) ?? 0) - (parseTimeToMinutes(slot.start) ?? 0));
      const cardBorder = isOngoing
        ? 'border-l-2 border-l-emerald-500'
        : (isNext ? 'border-l-2 border-l-teal-500' : (isOverlap ? 'border-l-2 border-l-amber-500' : ''));

      return `
        <div class="p-3 rounded-xl surface-subtle ${cardBorder} space-y-1.5 transition hover:border-teal-500/35 group">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-1.5 h-1.5 rounded-full shrink-0 ${isOngoing ? 'bg-emerald-500 animate-pulse' : col.dot}"></span>
              <span class="text-[11px] font-mono font-medium text-muted tabular-nums whitespace-nowrap">${escapeHTML(slot.start)}–${escapeHTML(slot.end)}</span>
              ${expanded && durMins > 0 ? `<span class="text-[10px] text-muted whitespace-nowrap">· ${formatDurationBR(durMins)}</span>` : ''}
            </div>
            <button type="button" onclick="openScheduleSlotModal('${escapeHTML(slot.id)}')" title="Editar aula"
              class="text-[11px] font-medium text-muted hover:text-teal-500 transition shrink-0">
              Editar
            </button>
          </div>

          <div class="flex items-baseline justify-between gap-2">
            <p class="text-xs sm:text-[13px] font-semibold leading-snug min-w-0">${escapeHTML(slot.subject)}</p>
            ${isOngoing ? `<span class="text-[10px] font-semibold text-emerald-500 shrink-0">Agora</span>` : ''}
            ${isNext && liveStatus.mode === 'upcoming_today' ? `<span class="text-[10px] font-medium text-teal-500 shrink-0">Próxima</span>` : ''}
          </div>

          ${(slot.room || slot.teacher || (slot.classType && slot.classType !== 'teorica')) ? `
            <p class="text-[11px] text-muted truncate">
              ${[(slot.classType && slot.classType !== 'teorica') ? (CLASS_TYPE_LABELS[slot.classType] || '') : '', slot.room, slot.teacher].filter(Boolean).map(escapeHTML).join(' · ')}
            </p>` : ''}

          ${isOngoing ? `
            <div class="pt-1 space-y-1">
              <div class="w-full h-1 rounded-full bg-slate-500/15 overflow-hidden">
                <div class="h-full rounded-full bg-emerald-500 transition-all" style="width:${liveStatus.progressPct}%"></div>
              </div>
              <p class="text-[10px] font-medium text-emerald-500">Termina em ${formatDurationBR(liveStatus.minutesLeft)}</p>
            </div>` : ''}

          ${(linked || isOverlap || isTodaySlot) ? `
            <div class="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[11px]">
              ${linked ? `
                <button type="button" onclick="openSubjectDetailModal('${escapeHTML(linked.id)}')"
                  class="font-medium ${linkedApproved ? 'text-emerald-500' : 'text-teal-500'} hover:underline transition tabular-nums">
                  Boletim: ${formatNumBR(linkedTotal)} pts →
                </button>` : '<span></span>'}
              <div class="flex items-center gap-1.5">
                ${isOverlap ? `<span class="font-medium text-amber-500">Conflito</span>` : ''}
                ${isTodaySlot ? `
                  <button type="button" onclick="markAbsenceFromClassSlot('${escapeHTML(slot.id)}')"
                    class="px-2 py-0.5 rounded-md text-[10px] font-bold transition tabular-nums ${markedToday ? 'bg-rose-500/15 text-rose-500' : 'surface-card text-muted hover:text-rose-500'}">
                    ${markedToday ? `Faltei (+${slotPeriods}) ↺` : `Faltei (+${slotPeriods})`}
                  </button>` : ''}
              </div>
            </div>` : ''}
        </div>`;
    }

    let scheduleCalibratorOpen = false;

    function toggleScheduleCalibrator() {
      scheduleCalibratorOpen = !scheduleCalibratorOpen;
      renderScheduleTab();
    }

    function applyBellPresetChange(nextPresetKey) {
      if (!SUAP_BELL_PRESETS[nextPresetKey]) return;
      const prevKey = getActiveBellPresetKey();
      state.config.bellPreset = nextPresetKey;
      if (Array.isArray(state.schedule) && state.schedule.length > 0) {
        state.schedule = remapScheduleSlotsToPreset(state.schedule, prevKey, nextPresetKey);
      }
      hapticTap(10);
      saveState();
      renderAll();
      showToast(`Padrão de horários atualizado para ${SUAP_BELL_PRESETS[nextPresetKey].shortLabel}!`, 'success');
    }

    function shiftAllScheduleSlotsByMinutes(deltaMins) {
      const delta = Number(deltaMins) || 0;
      if (!delta || !Array.isArray(state.schedule) || !state.schedule.length) {
        showToast('Cadastre ou puxe aulas antes de deslocar os horários.', 'info');
        return;
      }
      state.schedule = sortScheduleSlots(state.schedule.map(sl => {
        const st = parseTimeToMinutes(sl.start);
        const en = parseTimeToMinutes(sl.end);
        if (st === null || en === null) return sl;
        const nextSt = Math.max(0, Math.min(23 * 60 + 40, st + delta));
        const nextEn = Math.max(nextSt + 10, Math.min(23 * 60 + 59, en + delta));
        return Object.assign({}, sl, {
          start: minutesToHHMM(nextSt),
          end: minutesToHHMM(nextEn),
          suapSpec: ''
        });
      }));
      hapticTap(10);
      saveState();
      renderAll();
      const sign = delta > 0 ? `+${delta}` : `${delta}`;
      showToast(`Todas as aulas foram ajustadas em ${sign} min.`, 'success');
    }

    function renderScheduleCalibratorPanel() {
      const box = document.getElementById('schedule-calibrator-panel');
      if (!box) return;
      box.classList.toggle('hidden', !scheduleCalibratorOpen);
      if (!scheduleCalibratorOpen) {
        box.innerHTML = '';
        return;
      }
      const curKey = getActiveBellPresetKey();
      const presetBtns = Object.entries(SUAP_BELL_PRESETS).map(([k, p]) => {
        const active = k === curKey;
        return `<button type="button" onclick="applyBellPresetChange('${k}')"
          class="px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${active ? 'bg-teal-600 text-white shadow-sm' : 'surface-subtle text-muted hover:text-[var(--text-main)]'}">
          ${escapeHTML(p.label)}
        </button>`;
      }).join('');

      const shiftBtns = [-15, -10, -5, 5, 10, 15].map(d => {
        const lbl = d > 0 ? `+${d} min` : `${d} min`;
        return `<button type="button" onclick="shiftAllScheduleSlotsByMinutes(${d})"
          class="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold surface-subtle hover:border-teal-500/50 transition tabular-nums">${lbl}</button>`;
      }).join('');

      box.innerHTML = `
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-bold text-xs">Padrão de Horários do Campus (converte códigos do SUAP e aulas já salvas)</p>
              <p class="text-[11px] text-muted">Escolha a tabela oficial do seu campus ou desloque os minutos abaixo caso sua turma tenha horário específico.</p>
            </div>
            <button type="button" onclick="toggleScheduleCalibrator()" class="text-[11px] font-semibold text-muted hover:text-[var(--text-main)]">Fechar ✕</button>
          </div>
          <div class="flex flex-wrap gap-1.5">${presetBtns}</div>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <span class="text-[11px] text-muted font-medium">Ajuste fino em todas as aulas:</span>
            <div class="flex flex-wrap gap-1.5">${shiftBtns}</div>
          </div>
        </div>`;
    }

    function renderScheduleTab(nowDate = new Date()) {
      const liveEl = document.getElementById('schedule-live-banner');
      const controlsEl = document.getElementById('schedule-controls-bar');
      const dayTabsEl = document.getElementById('schedule-day-tabs');
      const gridEl = document.getElementById('schedule-grid');
      const clearBtn = document.getElementById('schedule-clear-btn');
      const suapBtn = document.getElementById('schedule-sync-suap-btn');
      if (!liveEl || !gridEl) return;
      renderScheduleCalibratorPanel();
      renderScheduleHolidaysSection(nowDate);

      const hasSuapSession = Boolean(typeof getSessionToken === 'function' && getSessionToken('suap'));
      const slots = sortScheduleSlots(state.schedule || []);
      const todayJsDay = nowDate.getDay();
      const liveStatus = getScheduleLiveStatus(slots, nowDate);
      const todayCount = slots.filter(s => s.day === todayJsDay).length;
      const totalMinsWeek = slots.reduce((acc, s) => {
        const st = parseTimeToMinutes(s.start);
        const en = parseTimeToMinutes(s.end);
        return acc + (st !== null && en !== null && en > st ? (en - st) : 0);
      }, 0);

      if (suapBtn && !suapBtn.disabled) {
        const labelSpan = suapBtn.querySelector('span');
        if (labelSpan) labelSpan.textContent = hasSuapSession ? 'Atualizar do SUAP' : 'Puxar do SUAP';
      }
      if (clearBtn) {
        clearBtn.classList.toggle('hidden', slots.length === 0);
        clearBtn.classList.toggle('inline-flex', slots.length > 0);
      }
      const shareBtn = document.getElementById('schedule-share-btn');
      if (shareBtn) {
        shareBtn.classList.toggle('hidden', slots.length === 0);
        shareBtn.classList.toggle('inline-flex', slots.length > 0);
      }
      const pngBtn = document.getElementById('schedule-png-btn');
      if (pngBtn) {
        pngBtn.classList.toggle('hidden', slots.length === 0);
        pngBtn.classList.toggle('inline-flex', slots.length > 0);
      }
      const icsBtn = document.getElementById('schedule-ics-btn');
      const hasExportable = slots.length > 0 || (state.tasks || []).some(isTaskPendingActive);
      if (icsBtn) {
        icsBtn.classList.toggle('hidden', !hasExportable);
        icsBtn.classList.toggle('inline-flex', hasExportable);
      }
      const turmaExpBtn = document.getElementById('schedule-turma-export-btn');
      if (turmaExpBtn) {
        turmaExpBtn.classList.toggle('hidden', !hasExportable);
        turmaExpBtn.classList.toggle('inline-flex', hasExportable);
      }

      const nowClockStr = nowDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const activeBellLabel = getActiveBellPreset().shortLabel;
      const syncBadgeHtml = `<span class="text-[11px] font-mono text-muted tabular-nums">· Agora ${escapeHTML(nowClockStr)} (${escapeHTML(activeBellLabel)})</span>` + (state.scheduleSyncLabel
        ? ` <span class="text-[11px] font-medium text-emerald-500">· ${escapeHTML(state.scheduleSyncLabel)}</span>`
        : '');

      // Banner de status ao vivo
      const todayFull = nowDate.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short' });
      const todayCap = todayFull.charAt(0).toUpperCase() + todayFull.slice(1);

      if (liveStatus.mode === 'empty') {
        liveEl.innerHTML = `
          <div class="space-y-1">
            <div class="flex flex-wrap items-baseline gap-2">
              <h2 class="text-sm font-semibold">Grade Horária</h2>
              <span class="text-xs text-muted">${escapeHTML(todayCap)}</span>
            </div>
            <p class="text-xs text-muted">Conecte sua conta do SUAP para puxar horários, salas e professores automaticamente.</p>
          </div>`;
      } else if (liveStatus.mode === 'ongoing') {
        const cur = liveStatus.current;
        liveEl.innerHTML = `
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>Em andamento
              </span>
              <span class="font-mono text-muted tabular-nums">${escapeHTML(cur.start)}–${escapeHTML(cur.end)}</span>
              <span class="text-emerald-500 font-medium">faltam ${formatDurationBR(liveStatus.minutesLeft)}</span>
              <span class="text-muted hidden sm:inline">· ${slots.length} aula(s)/sem</span>
              ${syncBadgeHtml}
            </div>
            <p class="text-sm font-semibold truncate">${escapeHTML(cur.subject)}${cur.room ? ` <span class="text-xs font-normal text-muted">· ${escapeHTML(cur.room)}</span>` : ''}</p>
            <div class="flex items-center gap-3 max-w-md">
              <div class="flex-1 h-1 rounded-full bg-slate-500/15 overflow-hidden">
                <div class="h-full rounded-full bg-emerald-500 transition-all" style="width:${liveStatus.progressPct}%"></div>
              </div>
              <span class="text-[10px] font-mono text-muted tabular-nums">${liveStatus.progressPct}%</span>
            </div>
          </div>`;
      } else if (liveStatus.mode === 'upcoming_today') {
        const nx = liveStatus.next;
        liveEl.innerHTML = `
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="font-semibold text-teal-500">Próxima aula hoje</span>
              <span class="font-mono text-muted tabular-nums">${escapeHTML(nx.start)}–${escapeHTML(nx.end)}</span>
              <span class="text-muted">em ${formatDurationBR(liveStatus.minutesUntil)}</span>
              ${syncBadgeHtml}
            </div>
            <p class="text-sm font-semibold truncate">${escapeHTML(nx.subject)}${nx.room ? ` <span class="text-xs font-normal text-muted">· ${escapeHTML(nx.room)}</span>` : ''}</p>
            <p class="text-[11px] text-muted">${escapeHTML(todayCap)} · ${todayCount} aula(s) hoje · ${slots.length} na semana (${formatDurationBR(totalMinsWeek)})</p>
          </div>`;
      } else {
        const nx = liveStatus.next;
        const dayText = liveStatus.nextDayDiff === 1 ? 'Amanhã' : getDayLabelById(nx.day);
        liveEl.innerHTML = `
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="font-semibold">Próxima aula</span>
              <span class="text-muted">${escapeHTML(todayCap)} · ${slots.length} aula(s)/sem (${formatDurationBR(totalMinsWeek)})</span>
              ${syncBadgeHtml}
            </div>
            <p class="text-sm font-semibold truncate">${escapeHTML(dayText)} às <span class="font-mono text-teal-500 tabular-nums">${escapeHTML(nx.start)}</span> · ${escapeHTML(nx.subject)}${nx.room ? ` <span class="text-xs font-normal text-muted">· ${escapeHTML(nx.room)}</span>` : ''}</p>
          </div>`;
      }

      if (!slots.length && state.scheduleViewMode !== 'month') {
        if (controlsEl) {
          controlsEl.classList.remove('hidden');
          controlsEl.classList.add('flex');
        }
        if (dayTabsEl) {
          dayTabsEl.innerHTML = `<p class="text-xs text-muted">Alterne para <strong>Mês</strong> ao lado para ver provas, prazos do AVA e feriados.</p>`;
        }
        document.querySelectorAll('.schv-btn').forEach(btn => {
          const active = btn.dataset.schv === state.scheduleViewMode;
          btn.className = 'schv-btn px-3 py-1 rounded-lg text-xs transition ' +
            (active ? 'bg-[var(--bg-card)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
        });
        gridEl.innerHTML = `
          <div class="surface-card rounded-2xl p-8 sm:p-10 text-center space-y-4">
            <div class="max-w-md mx-auto space-y-1.5">
              <h3 class="text-sm font-semibold">Carregue sua grade direto do SUAP</h3>
              <p class="text-xs text-muted leading-relaxed">Ao entrar com seu login do SUAP, suas aulas, salas e professores são preenchidos automaticamente. Você também pode colar os horários, importar o Pacote da Turma ou ver o Calendário Mensal.</p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" onclick="syncScheduleFromSuap({ manual: true })" class="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">
                ${hasSuapSession ? 'Atualizar do SUAP' : 'Conectar SUAP'}
              </button>
              <button type="button" onclick="setScheduleViewMode('month')" class="px-3.5 py-2 rounded-lg text-xs font-semibold surface-subtle hover:border-teal-500/40 transition">Ver Calendário do Mês</button>
              <button type="button" onclick="openSchedulePasteModal()" class="px-3.5 py-2 rounded-lg text-xs font-medium surface-subtle hover:border-teal-500/40 transition">Colar horários</button>
              <button type="button" onclick="openScheduleSlotModal()" class="px-3 py-2 rounded-lg text-xs font-medium text-muted hover:text-[var(--text-main)] transition">+ Manual</button>
            </div>
          </div>`;
        return;
      }

      if (state.scheduleViewMode === 'month') {
        if (controlsEl) {
          controlsEl.classList.remove('hidden');
          controlsEl.classList.add('flex');
        }
        if (dayTabsEl) {
          dayTabsEl.innerHTML = `<p class="text-xs text-muted">Calendário unificado: provas, entregas do AVA e feriados do campus</p>`;
        }
        document.querySelectorAll('.schv-btn').forEach(btn => {
          const active = btn.dataset.schv === 'month';
          btn.className = 'schv-btn px-3 py-1 rounded-lg text-xs transition ' +
            (active ? 'bg-[var(--bg-card)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
        });
        gridEl.innerHTML = renderMonthlyAcademicCalendarHTML(nowDate);
        return;
      }

      const hasSaturday = slots.some(s => s.day === 6);
      const visibleDays = hasSaturday ? SCHEDULE_DAYS : SCHEDULE_DAYS.slice(0, 5);
      if (!visibleDays.some(d => d.id === selectedScheduleDay)) {
        selectedScheduleDay = visibleDays[0].id;
      }

      if (controlsEl) {
        controlsEl.classList.remove('hidden');
        controlsEl.classList.add('flex');
      }

      // Tabs de dia: no mobile sempre visíveis; no desktop visíveis no modo "Dia Selecionado", e texto resumo no modo "Semana Completa"
      if (dayTabsEl) {
        const pillsHtml = visibleDays.map(d => {
          const count = slots.filter(s => s.day === d.id).length;
          const isToday = d.id === todayJsDay;
          const active = d.id === selectedScheduleDay;
          const dISO = getWeekDayDateISO(nowDate, d.id);
          const dHol = getHolidayForDate(state.holidays, dISO);
          return `
            <button type="button" onclick="selectScheduleDay(${d.id})"
              title="${dHol ? `Feriado/Recesso: ${escapeHTML(dHol.name)}` : d.label}"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition ${active ? 'bg-[var(--bg-hover)] text-[var(--text-main)] font-semibold border border-teal-500/35' : 'text-muted font-medium hover:text-[var(--text-main)]'}">
              <span>${d.short}</span>
              ${isToday ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Hoje"></span>` : ''}
              ${dHol ? `<span class="w-1.5 h-1.5 rounded-full bg-rose-500" title="${escapeHTML(dHol.name)}"></span>` : ''}
              <span class="text-[10px] font-mono text-muted tabular-nums">${dHol ? 'Fer.' : count}</span>
            </button>`;
        }).join('');

        if (state.scheduleViewMode === 'week') {
          dayTabsEl.innerHTML = `
            <div class="flex lg:hidden items-center gap-1">${pillsHtml}</div>
            <p class="hidden lg:block text-xs text-muted">
              ${hasSaturday ? 'Segunda a Sábado' : 'Segunda a Sexta'} · clique em <span class="font-semibold text-teal-500">+</span> para adicionar aula
            </p>`;
        } else {
          dayTabsEl.innerHTML = `<div class="flex items-center gap-1">${pillsHtml}</div>`;
        }
      }

      document.querySelectorAll('.schv-btn').forEach(btn => {
        const active = btn.dataset.schv === state.scheduleViewMode;
        btn.className = 'schv-btn px-3 py-1 rounded-lg text-xs transition ' +
          (active ? 'bg-[var(--bg-card)] text-[var(--text-main)] font-semibold' : 'text-muted font-medium hover:text-[var(--text-main)]');
      });

      const getShiftBucket = slot => {
        const m = parseTimeToMinutes(slot.start) ?? 0;
        if (m < 12 * 60 + 30) return 'Manhã';
        if (m < 18 * 60 + 30) return 'Tarde';
        return 'Noite';
      };

      const renderDayColumn = (d, expanded = false) => {
        const daySlots = slots.filter(s => s.day === d.id);
        const overlaps = detectScheduleOverlaps(daySlots);
        const isToday = d.id === todayJsDay;
        const dayISO = getWeekDayDateISO(nowDate, d.id);
        const dayHoliday = getHolidayForDate(state.holidays, dayISO);
        const dayExams = (state.tasks || []).filter(t => isTaskPendingActive(t) && t.dueDate === dayISO && isExamTask(t));
        const distinctShifts = new Set(daySlots.map(getShiftBucket));
        const showShiftDividers = distinctShifts.size > 1;

        let lastShift = null;
        const cardsHtml = daySlots.map(sl => {
          const curShift = getShiftBucket(sl);
          const divider = (showShiftDividers && curShift !== lastShift)
            ? `<div class="flex items-center gap-2 ${lastShift ? 'pt-1.5' : ''}">
                 <span class="text-[10px] font-extrabold uppercase tracking-wider text-muted">${curShift}</span>
                 <span class="flex-1 h-px bg-slate-500/15"></span>
               </div>`
            : '';
          lastShift = curShift;
          return divider + renderScheduleSlotCard(sl, { liveStatus, isOverlap: overlaps.has(sl.id), expanded });
        }).join('');

        const holidayBannerHtml = dayHoliday ? `
          <div class="px-2.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-500 text-[11px] font-semibold leading-snug">
            🏖 ${escapeHTML(dayHoliday.name)}
          </div>` : '';

        const examBannerHtml = dayExams.map(ex => `
          <button type="button" onclick="openTaskModal('${escapeHTML(ex.id)}')"
            class="w-full text-left px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-500 text-[11px] font-semibold truncate hover:bg-amber-500/25 transition">
            📝 Prova: ${escapeHTML(ex.title)}
          </button>`).join('');

        return `
          <div class="surface-card rounded-2xl p-3.5 flex flex-col gap-3 ${isToday ? 'border-teal-500/45' : (dayHoliday ? 'border-rose-500/30' : '')}">
            <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-500/15">
              <div class="flex items-center gap-2 min-w-0">
                <h3 class="text-xs sm:text-sm font-extrabold truncate">${expanded ? d.label : d.short}</h3>
                <span class="text-[10px] font-mono text-muted">${escapeHTML(dayISO.slice(8, 10) + '/' + dayISO.slice(5, 7))}</span>
                ${isToday ? `<span class="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-teal-500/15 text-teal-700 dark:text-teal-300 uppercase">Hoje</span>` : ''}
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[10px] font-bold text-muted">${daySlots.length}</span>
                <button type="button" onclick="openScheduleSlotModal(null, ${d.id})" title="Adicionar aula em ${d.label}"
                  class="w-6 h-6 inline-flex items-center justify-center rounded-lg surface-subtle text-xs font-extrabold hover:text-teal-500 hover:border-teal-500/50 transition">+</button>
              </div>
            </div>
            ${holidayBannerHtml}
            ${examBannerHtml}
            <div class="space-y-2.5 flex-1 ${dayHoliday ? 'opacity-50' : ''}">
              ${daySlots.length
                ? cardsHtml
                : `<div class="py-6 px-3 rounded-xl surface-subtle text-center text-[11px] text-muted">${dayHoliday ? 'Sem aulas letivas' : 'Sem aulas cadastradas'}</div>`}
            </div>
          </div>`;
      };

      const selectedDayObj = visibleDays.find(d => d.id === selectedScheduleDay) || visibleDays[0];
      const desktopCols = visibleDays.length === 6 ? 'lg:grid-cols-6' : 'lg:grid-cols-5';

      if (state.scheduleViewMode === 'day') {
        gridEl.innerHTML = `<div class="max-w-2xl">${renderDayColumn(selectedDayObj, true)}</div>`;
      } else {
        gridEl.innerHTML = `
          <div class="lg:hidden">${renderDayColumn(selectedDayObj, true)}</div>
          <div class="hidden lg:grid ${desktopCols} gap-3.5 items-start">
            ${visibleDays.map(d => renderDayColumn(d, false)).join('')}
          </div>`;
      }
    }

    function encodeBase64UrlUtf8(str) {
      const bytes = new TextEncoder().encode(String(str || ''));
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function decodeBase64UrlUtf8(b64url) {
      let b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }

    function buildClassPackagePayload() {
      const slots = sortScheduleSlots(state.schedule || []).slice(0, 80).map(s => ({
        day: Number(s.day) || 1,
        start: String(s.start || ''),
        end: String(s.end || ''),
        subject: String(s.subject || '').slice(0, 120),
        room: String(s.room || '').slice(0, 60),
        teacher: String(s.teacher || '').slice(0, 100),
        classType: ['teorica', 'pratica', 'ead'].includes(s.classType) ? s.classType : 'teorica',
        color: SCHEDULE_COLOR_KEYS.includes(s.color) ? s.color : 'teal'
      }));
      const sharedExams = (state.tasks || [])
        .filter(t => t && t.source === 'extra' && t.status !== 'done' && daysUntil(t.dueDate) >= -1)
        .slice(0, 40)
        .map(t => ({
          title: String(t.title || '').slice(0, 140),
          category: String(t.category || 'Prova Presencial').slice(0, 60),
          dueDate: String(t.dueDate || '').slice(0, 10),
          subjectName: String(getSubjectNameById(t.subjectId) || '').slice(0, 120)
        }));
      const label = String(state.studentProfile?.turma || state.studentProfile?.curso || 'Turma IFMG').trim().slice(0, 80);
      return {
        kind: 'radar_pacote_turma_v1',
        exportedAt: toLocalISO(new Date()),
        turmaLabel: label || 'Turma IFMG',
        bellPreset: getActiveBellPresetKey(),
        schedule: slots,
        sharedExams
      };
    }

    async function exportClassPackage() {
      const pkg = buildClassPackagePayload();
      if (!pkg.schedule.length && !pkg.sharedExams.length) {
        showToast('Cadastre aulas ou datas de provas antes de gerar o Pacote da Turma.', 'info');
        return;
      }
      const jsonStr = JSON.stringify(pkg, null, 2);
      const compactStr = JSON.stringify(pkg);
      const b64 = encodeBase64UrlUtf8(compactStr);
      const canShareUrl = /^https?:$/i.test(location.protocol) && b64.length <= 6500;
      const shareUrl = canShareUrl ? `${location.origin}${location.pathname}#turma=${b64}` : '';

      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pacote-turma-${toLocalISO(new Date())}.radarturma.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (shareUrl && navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(shareUrl);
          showToast(`Pacote baixado e link rápido copiado (${pkg.schedule.length} aulas, ${pkg.sharedExams.length} provas · zero dados pessoais)!`, 'success');
          return;
        } catch (_) {}
      }
      showToast(`Pacote da Turma exportado (${pkg.schedule.length} aulas, ${pkg.sharedExams.length} provas · zero dados pessoais)!`, 'success');
    }

    async function applyClassPackagePayload(pkg) {
      if (!pkg || pkg.kind !== 'radar_pacote_turma_v1') {
        showToast('Este arquivo não é um Pacote da Turma válido do Radar.', 'error');
        return;
      }
      const inSlots = Array.isArray(pkg.schedule) ? pkg.schedule : [];
      const inExams = Array.isArray(pkg.sharedExams) ? pkg.sharedExams : [];
      if (!inSlots.length && !inExams.length) {
        showToast('O pacote da turma está vazio.', 'warn');
        return;
      }
      const ok = await openConfirmDialog(
        `Importar ${pkg.turmaLabel || 'Pacote da Turma'}`,
        `Deseja importar ${inSlots.length} aula(s) na grade e ${inExams.length} data(s) de provas/trabalhos? Suas notas, faltas e anotações pessoais NÃO serão alteradas.`
      );
      if (!ok) return;

      if (pkg.bellPreset && SUAP_BELL_PRESETS[pkg.bellPreset]) {
        state.config.bellPreset = pkg.bellPreset;
      }

      const matchLocalSubjectId = (rawName) => {
        const norm = normalizeText(rawName || '');
        if (!norm) return '';
        const found = (state.subjects || []).find(s => {
          const sn = normalizeText(s.name);
          return sn === norm || (norm.length >= 4 && (sn.includes(norm) || norm.includes(sn)));
        });
        return found ? found.id : '';
      };

      let addedSlots = 0;
      const existingSigs = new Set((state.schedule || []).map(s => `${s.day}|${s.start}|${s.end}|${normalizeText(s.subject)}`));
      const nextSlots = [...(state.schedule || [])];
      for (const rawSl of inSlots.slice(0, 80)) {
        const sl = normalizeScheduleSlot({
          ...rawSl,
          id: uid(),
          subjectId: matchLocalSubjectId(rawSl.subject),
          source: 'manual'
        });
        if (!sl) continue;
        const sig = `${sl.day}|${sl.start}|${sl.end}|${normalizeText(sl.subject)}`;
        if (existingSigs.has(sig)) continue;
        existingSigs.add(sig);
        nextSlots.push(sl);
        addedSlots++;
      }
      state.schedule = sortScheduleSlots(nextSlots);

      let addedExams = 0;
      const existingTaskSigs = new Set((state.tasks || []).map(t => `${t.dueDate}|${normalizeText(t.title)}`));
      for (const ex of inExams.slice(0, 40)) {
        const title = String(ex?.title || '').trim().slice(0, 140);
        const dueDate = String(ex?.dueDate || '').trim();
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) continue;
        const sig = `${dueDate}|${normalizeText(title)}`;
        if (existingTaskSigs.has(sig)) continue;
        existingTaskSigs.add(sig);
        state.tasks.push({
          id: uid(),
          uidIcs: '',
          title,
          source: 'extra',
          category: String(ex.category || 'Prova Presencial').slice(0, 60),
          subjectId: matchLocalSubjectId(ex.subjectName || title),
          dueDate,
          priority: 'alta',
          status: 'todo',
          description: `Importado do Pacote da Turma (${pkg.turmaLabel || 'IFMG'})`,
          subtasks: []
        });
        addedExams++;
      }

      saveState();
      switchTab('schedule', { forceRender: true });
      showToast(`Turma importada: +${addedSlots} aula(s) e +${addedExams} prova(s)/entrega(s)!`, 'success');
    }

    function importClassPackageFile(ev) {
      const file = ev.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const pkg = JSON.parse(String(e.target?.result || ''));
          applyClassPackagePayload(pkg);
        } catch (_) {
          showToast('Arquivo de Pacote da Turma inválido.', 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
      ev.target.value = '';
    }

    function checkUrlHashClassPackage() {
      const h = String(location.hash || '');
      if (!h.startsWith('#turma=')) return;
      const encoded = h.slice('#turma='.length).trim();
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch (_) {}
      if (!encoded) return;
      try {
        const pkg = JSON.parse(decodeBase64UrlUtf8(encoded));
        setTimeout(() => applyClassPackagePayload(pkg), 260);
      } catch (_) {
        showToast('Link de Pacote da Turma inválido ou truncado.', 'warn');
      }
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function wrapCanvasTextLines(ctx, text, maxWidth, maxLines) {
      const words = String(text || '').trim().split(/\s+/).filter(Boolean);
      const lines = [];
      while (words.length && lines.length < maxLines) {
        let line = words.shift();
        while (words.length && ctx.measureText(line + ' ' + words[0]).width <= maxWidth) {
          line += ' ' + words.shift();
        }
        const truncated = ctx.measureText(line).width > maxWidth || (words.length > 0 && lines.length === maxLines - 1);
        if (truncated) {
          while (line.length && ctx.measureText(line + '…').width > maxWidth) line = line.slice(0, -1);
          line = line.trimEnd() + '…';
        }
        lines.push(line);
      }
      return lines;
    }

    function drawShareableSchedule(ctx, slots) {
      const days = SCHEDULE_DAYS.slice(0, slots.some(slot => Number(slot.day) === 6) ? 6 : 5);
      const rowsByStart = new Map();
      for (const slot of slots) {
        const minute = parseTimeToMinutes(slot.start);
        if (minute === null) continue;
        if (!rowsByStart.has(minute)) rowsByStart.set(minute, new Map());
        const slotsByDay = rowsByStart.get(minute);
        const day = Number(slot.day);
        if (!slotsByDay.has(day)) slotsByDay.set(day, []);
        slotsByDay.get(day).push(slot);
      }
      const rows = [...rowsByStart.entries()].sort((a, b) => a[0] - b[0]).map(([minute, byDay]) => ({
        time: String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0'),
        byDay,
        bands: Math.max(1, ...[...byDay.values()].map(group => group.length))
      }));

      const width = 1540, inset = 44, timeWidth = 116, dayHeight = 62, rowTop = 252, bandHeight = 103;
      const dayWidth = (width - inset * 2 - timeWidth) / days.length;
      const gridHeight = rows.reduce((n, row) => n + row.bands * bandHeight, 0);
      const height = rowTop + gridHeight + 76;
      const scale = Math.min(1.35, 4096 / Math.max(width, height), Math.sqrt(11_000_000 / (width * height)));
      ctx.canvas.width = Math.ceil(width * scale);
      ctx.canvas.height = Math.ceil(height * scale);
      ctx.scale(scale, scale);
      const ink = '#132d36', dim = '#52666f', soft = '#e3ebe7';
      const colors = {
        teal: ['#e3f2ec', '#126558'], sky: ['#e4eff8', '#275a89'],
        emerald: ['#e9f2df', '#4b652a'], amber: ['#f9ecd9', '#805818'],
        violet: ['#efe8f7', '#67488d'], rose: ['#f8e7ec', '#8c4057']
      };
      const bySubject = new Map();
      const roundBox = (x, y, w, h, radius, fill) => {
        drawRoundedRectPath(ctx, x, y, w, h, radius);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      const rect = (x, y, w, h, fill) => {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, w, h);
      };
      const setFont = (size, weight) => { ctx.font = weight + ' ' + size + 'px system-ui, sans-serif'; };
      const print = (value, x, y, size, weight, color) => {
        setFont(size, weight);
        ctx.fillStyle = color;
        ctx.fillText(value, x, y);
      };

      rect(0, 0, width, height, '#f2f5f1');
      rect(0, 0, width, 164, '#102e36');
      rect(0, 160, width, 4, '#64caa7');
      print('RADAR DO ESTUDANTE', inset, 52, 21, 660, '#a0dec9');
      print('Horário semanal', inset, 121, 62, 760, '#ffffff');
      const weekdays = new Set(slots.map(slot => Number(slot.day))).size;
      const exportedSlots = [...rowsByStart.values()].reduce((sum, dayMap) =>
        sum + [...dayMap.values()].reduce((count, group) => count + group.length, 0), 0);
      const caption = exportedSlots + (exportedSlots === 1 ? ' aula' : ' aulas') + ' · ' + weekdays + (weekdays === 1 ? ' dia' : ' dias');
      setFont(23, 620);
      print(caption, width - inset - ctx.measureText(caption).width, 115, 23, 620, '#e4f4ec');

      roundBox(inset, rowTop - dayHeight, width - inset * 2, dayHeight + gridHeight, 18, '#ffffff');
      print('INÍCIO', inset + 14, rowTop - 24, 17, 720, dim);
      days.forEach((day, dayIndex) => {
        const x = inset + timeWidth + dayIndex * dayWidth;
        print(day.label, x + 13, rowTop - 24, 23, 720, ink);
        rect(x, rowTop - dayHeight + 10, 1, dayHeight + gridHeight - 20, soft);
      });

      let y = rowTop;
      for (const row of rows) {
        const rowHeight = row.bands * bandHeight;
        rect(inset + 1, y, width - inset * 2 - 2, 1, soft);
        print(row.time, inset + 14, y + 40, 29, 730, ink);
        days.forEach((day, dayIndex) => {
          const x = inset + timeWidth + dayIndex * dayWidth + 7;
          const cellWidth = dayWidth - 14;
          for (const [position, slot] of (row.byDay.get(day.id) || []).entries()) {
            const cellY = y + 6 + position * bandHeight;
            const name = String(slot.subject || 'Aula');
            const key = normalizeText(name);
            if (!bySubject.has(key)) bySubject.set(key, colors[slot.color] || colors.teal);
            const [paper, accent] = bySubject.get(key);
            roundBox(x, cellY, cellWidth, bandHeight - 12, 12, paper);
            roundBox(x + 8, cellY + 11, 4, 66, 2, accent);
            let fontSize = 22;
            setFont(fontSize, 740);
            let nameLines = wrapCanvasTextLines(ctx, name, cellWidth - 30, 2);
            if (nameLines.some(line => line.endsWith('…'))) {
              fontSize = 18;
              setFont(fontSize, 740);
              nameLines = wrapCanvasTextLines(ctx, name, cellWidth - 30, 3);
            }
            nameLines.forEach((line, index) =>
              print(line, x + 20, cellY + fontSize + 4 + index * (fontSize + 2), fontSize, 740, ink));
            const location = String(slot.room || '').trim().replace(/\s*[-–—]\s*IFMG\b.*$/i, '');
            const metadata = ['até ' + slot.end, location].filter(Boolean).join(' · ');
            setFont(16, 620);
            const fitted = wrapCanvasTextLines(ctx, metadata, cellWidth - 29, 1)[0];
            if (fitted) print(fitted, x + 20, cellY + 77, 16, 620, accent);
          }
        });
        y += rowHeight;
      }
      print('Grade semanal · horário de 24 horas', inset, height - 28, 18, 540, dim);
    }

    function exportScheduleAsPng() {
      const slots = sortScheduleSlots(state.schedule || []).filter(slot => Number(slot.day) >= 1 && Number(slot.day) <= 6);
      if (!slots.length) {
        showToast('Cadastre ou importe suas aulas para gerar a imagem.', 'info');
        return;
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        showToast('Este navegador não conseguiu preparar a imagem.', 'error');
        return;
      }
      drawShareableSchedule(ctx, slots);
      canvas.toBlob(blob => {
        if (!blob) {
          showToast('Não foi possível gerar a imagem PNG.', 'error');
          return;
        }
        const url = URL.createObjectURL(blob);
        const filename = 'grade-horaria-radar-' + toLocalISO(new Date()) + '.png';
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
        const shareData = file ? { files: [file], title: 'Horário semanal' } : null;
        const canShare = !!shareData && typeof navigator.share === 'function' && navigator.canShare?.(shareData);
        hapticTap(12);
        showToast('Imagem da grade pronta.', 'success', canShare ? {
          actionLabel: 'Compartilhar',
          duration: 10000,
          onAction: () => navigator.share(shareData).catch(error => {
            if (error.name !== 'AbortError') showToast('Use o PNG baixado para compartilhar.', 'info');
          })
        } : {});
      }, 'image/png');
    }

    function escapeIcsText(val) {
      return String(val || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
    }

    function exportScheduleAndExamsIcs() {
      const slots = sortScheduleSlots(state.schedule || []);
      const pendingTasks = (state.tasks || []).filter(isTaskPendingActive);
      if (!slots.length && !pendingTasks.length) {
        showToast('Nenhuma aula ou entrega pendente para exportar no calendário.', 'info');
        return;
      }

      const now = new Date();
      const dtStamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
      const byDayMap = { 1: 'MO', 2: 'TU', 3: 'WE', 4: 'TH', 5: 'FR', 6: 'SA' };
      const curJsDay = now.getDay();
      const mondayOffset = curJsDay === 0 ? -6 : (1 - curJsDay);
      const weekMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset);
      const pad2 = n => String(n).padStart(2, '0');
      const fmtLocalDate = d => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;

      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Radar do Estudante//IFMG Grade e Provas//PT-BR',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Radar do Estudante (Aulas e Provas)'
      ];

      slots.forEach(sl => {
        const dayNum = Number(sl.day) || 1;
        const byDay = byDayMap[dayNum] || 'MO';
        const d = new Date(weekMonday.getFullYear(), weekMonday.getMonth(), weekMonday.getDate() + (dayNum - 1));
        const datePart = fmtLocalDate(d);
        const stClean = String(sl.start || '07:30').replace(':', '') + '00';
        const enClean = String(sl.end || '09:10').replace(':', '') + '00';
        const descParts = [
          sl.classType && CLASS_TYPE_LABELS[sl.classType] ? `Tipo: ${CLASS_TYPE_LABELS[sl.classType]}` : '',
          sl.teacher ? `Professor(a): ${sl.teacher}` : '',
          'Gerado pelo Radar do Estudante'
        ].filter(Boolean).join('\n');

        lines.push(
          'BEGIN:VEVENT',
          `UID:radar-slot-${sl.id || uid()}@radardoestudante.local`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART:${datePart}T${stClean}`,
          `DTEND:${datePart}T${enClean}`,
          `RRULE:FREQ=WEEKLY;BYDAY=${byDay};COUNT=20`,
          `SUMMARY:${escapeIcsText(sl.subject)}`,
          ...(sl.room ? [`LOCATION:${escapeIcsText(sl.room)}`] : []),
          `DESCRIPTION:${escapeIcsText(descParts)}`,
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeIcsText('Aula em 15 min: ' + sl.subject)}`,
          'TRIGGER:-PT15M',
          'END:VALARM',
          'END:VEVENT'
        );
      });

      pendingTasks.forEach(t => {
        const m = String(t.dueDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return;
        const dateVal = `${m[1]}${m[2]}${m[3]}`;
        const nextDay = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1);
        const endVal = fmtLocalDate(nextDay);
        const subjName = getSubjectNameById(t.subjectId);
        const prefix = isExamTask(t) ? '[PROVA] ' : (t.source === 'moodle' ? '[AVA] ' : '[ENTREGA] ');
        const summary = `${prefix}${t.title}${subjName ? ' — ' + subjName : ''}`;
        lines.push(
          'BEGIN:VEVENT',
          `UID:radar-task-${t.id || uid()}@radardoestudante.local`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART;VALUE=DATE:${dateVal}`,
          `DTEND;VALUE=DATE:${endVal}`,
          `SUMMARY:${escapeIcsText(summary)}`,
          `DESCRIPTION:${escapeIcsText(t.description || t.category || 'Prazo acadêmico — Radar do Estudante')}`,
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeIcsText('Lembrete: ' + summary)}`,
          'TRIGGER:-PT12H',
          'END:VALARM',
          'END:VEVENT'
        );
      });

      lines.push('END:VCALENDAR');
      const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `agenda-radar-${toLocalISO(now)}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      hapticTap(12);
      showToast('Arquivo .ics baixado! Abra para adicionar ao Google Agenda / Calendário.', 'success');
    }

    function selectScheduleColor(colorKey) {
      const key = SCHEDULE_COLOR_KEYS.includes(colorKey) ? colorKey : 'teal';
      const inp = document.getElementById('sched-color');
      if (inp) inp.value = key;
      document.querySelectorAll('.scol-btn').forEach(btn => {
        const active = btn.dataset.scol === key;
        btn.classList.toggle('ring-2', active);
        btn.classList.toggle('ring-offset-2', active);
        btn.classList.toggle('ring-white', active);
        btn.classList.toggle('scale-110', active);
      });
    }

    function applyScheduleTimePreset(start, end) {
      const sEl = document.getElementById('sched-start');
      const eEl = document.getElementById('sched-end');
      if (sEl) sEl.value = start;
      if (eEl) eEl.value = end;
    }

    function onScheduleSubjectSelectChange(subjId) {
      if (!subjId) return;
      const found = state.subjects.find(s => s.id === subjId);
      const nameInp = document.getElementById('sched-subject');
      if (found && nameInp) nameInp.value = found.name;
    }

    function openScheduleSlotModal(slotId = null, presetDay = null) {
      populateSubjectSelects();
      const slot = slotId ? (state.schedule || []).find(s => s.id === slotId) : null;
      const isEdit = Boolean(slot);
      const bell = getActiveBellPreset();
      const dur = Number(bell.duration) || 50;
      const m1 = minutesToHHMM(bell.M[0]);
      const m2End = minutesToHHMM(bell.M[1] + dur);
      const m3 = minutesToHHMM(bell.M[2]);
      const m3End = minutesToHHMM(bell.M[2] + dur);
      const m4 = minutesToHHMM(bell.M[3]);
      const m5End = minutesToHHMM(bell.M[4] + dur);
      const v1 = minutesToHHMM(bell.V[0]);
      const v2End = minutesToHHMM(bell.V[1] + dur);
      const v4 = minutesToHHMM(bell.V[3]);
      const v5End = minutesToHHMM(bell.V[4] + dur);
      const n1 = minutesToHHMM(bell.N[0]);
      const n2End = minutesToHHMM(bell.N[1] + dur);

      const presetsRow = document.getElementById('sched-presets-row');
      if (presetsRow) {
        const pairs = [
          [m1, m2End],
          [m3, m3End],
          [m4, m5End],
          [v1, v2End],
          [v4, v5End],
          [n1, n2End]
        ];
        presetsRow.innerHTML = pairs.map(([st, en]) =>
          `<button type="button" onclick="applyScheduleTimePreset('${st}','${en}')" class="px-2 py-1 rounded-lg text-[10px] font-bold surface-subtle hover:border-teal-500/50 transition tabular-nums">${st}–${en}</button>`
        ).join('');
      }

      document.getElementById('modal-schedule-title').textContent = isEdit ? 'Editar Aula' : 'Adicionar Aula';
      document.getElementById('sched-id').value = isEdit ? slot.id : '';
      document.getElementById('sched-day').value = String(isEdit ? slot.day : (presetDay || selectedScheduleDay || 1));
      document.getElementById('sched-subject').value = isEdit ? slot.subject : '';
      document.getElementById('sched-subject-select').value = isEdit && state.subjects.some(s => s.id === slot.subjectId) ? slot.subjectId : '';
      document.getElementById('sched-start').value = isEdit ? slot.start : m1;
      document.getElementById('sched-end').value = isEdit ? slot.end : m2End;
      document.getElementById('sched-room').value = isEdit ? slot.room : '';
      document.getElementById('sched-teacher').value = isEdit ? slot.teacher : '';
      const typeEl = document.getElementById('sched-type');
      if (typeEl) typeEl.value = isEdit ? (slot.classType || 'teorica') : 'teorica';

      const repWrap = document.getElementById('sched-repeat-days-wrap');
      if (repWrap) repWrap.classList.toggle('hidden', isEdit);
      document.querySelectorAll('.sched-rep-day').forEach(chk => { chk.checked = false; });

      const delBtn = document.getElementById('sched-delete-btn');
      if (delBtn) delBtn.classList.toggle('hidden', !isEdit);

      const nextColor = isEdit ? slot.color : SCHEDULE_COLOR_KEYS[(state.schedule || []).length % SCHEDULE_COLOR_KEYS.length];
      selectScheduleColor(nextColor);
      openModal('modal-schedule-slot');
      setTimeout(() => document.getElementById('sched-subject')?.focus(), 40);
    }

    function saveScheduleSlotForm(ev) {
      ev.preventDefault();
      const id = document.getElementById('sched-id').value.trim();
      const day = Number(document.getElementById('sched-day').value) || 1;
      const start = document.getElementById('sched-start').value;
      const end = document.getElementById('sched-end').value;
      const subject = document.getElementById('sched-subject').value.trim();
      const subjectId = document.getElementById('sched-subject-select').value.trim();
      const room = document.getElementById('sched-room').value.trim();
      const teacher = document.getElementById('sched-teacher').value.trim();
      const classType = document.getElementById('sched-type')?.value || 'teorica';
      const color = document.getElementById('sched-color').value || 'teal';

      const stMins = parseTimeToMinutes(start);
      const enMins = parseTimeToMinutes(end);
      if (!subject || stMins === null || enMins === null) {
        showToast('Informe disciplina e horário válido.', 'warn');
        return;
      }
      if (enMins <= stMins) {
        showToast('O horário de término precisa ser depois do início.', 'warn');
        return;
      }

      if (!Array.isArray(state.schedule)) state.schedule = [];

      if (id) {
        const idx = state.schedule.findIndex(s => s.id === id);
        if (idx >= 0) {
          state.schedule[idx] = normalizeScheduleSlot({ id, day, start, end, subject, subjectId, room, teacher, classType, color });
        }
        selectedScheduleDay = day;
        showToast('Aula atualizada na grade!', 'success');
      } else {
        const targetDays = new Set([day]);
        document.querySelectorAll('.sched-rep-day:checked').forEach(chk => {
          const d = Number(chk.value);
          if (d >= 1 && d <= 6) targetDays.add(d);
        });
        targetDays.forEach(d => {
          const created = normalizeScheduleSlot({ day: d, start, end, subject, subjectId, room, teacher, classType, color });
          if (created) state.schedule.push(created);
        });
        selectedScheduleDay = day;
        showToast(targetDays.size > 1 ? `${targetDays.size} aulas adicionadas na grade!` : 'Aula adicionada na grade!', 'success');
      }

      state.schedule = sortScheduleSlots(state.schedule);
      saveState();
      closeModal('modal-schedule-slot');
      renderAll();
    }

    function renderScheduleHolidaysSection(nowDate = new Date()) {
      const summaryEl = document.getElementById('schedule-next-holiday-summary');
      const bodyEl = document.getElementById('schedule-holidays-body');
      if (!bodyEl) return;

      const list = Array.isArray(state.holidays) ? state.holidays : [];
      const next = getNextHoliday(list, nowDate);
      if (summaryEl) {
        if (!next) {
          summaryEl.textContent = `${list.length} cadastrado(s)`;
        } else if (next.daysUntil === 0) {
          summaryEl.textContent = `Hoje: ${next.holiday.name}`;
        } else {
          summaryEl.textContent = `Próximo em ${next.daysUntil}d · ${next.holiday.name}`;
        }
      }

      const todayISO = toLocalISO(nowDate);
      const upcoming = list.filter(h => h.dateISO >= todayISO);
      const past = list.filter(h => h.dateISO < todayISO);
      const ordered = upcoming.concat(past);

      const rowsHtml = ordered.length
        ? ordered.map(h => {
            const isPast = h.dateISO < todayISO;
            const isToday = h.dateISO === todayISO;
            return `
              <div class="py-2 flex items-center justify-between gap-3 ${isPast ? 'opacity-50' : ''}">
                <div class="min-w-0 flex items-center gap-2.5">
                  <span class="font-mono text-[11px] text-muted tabular-nums shrink-0">${formatDateBR(h.dateISO)}</span>
                  <span class="text-xs font-medium truncate ${isToday ? 'text-teal-500 font-semibold' : ''}">${escapeHTML(h.name)}</span>
                </div>
                <button type="button" onclick="deleteHolidayById('${escapeHTML(h.id)}')" aria-label="Remover feriado"
                  class="px-1.5 py-0.5 text-[11px] text-muted hover:text-rose-500 transition shrink-0">✕</button>
              </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-2">Nenhum feriado ou recesso cadastrado.</p>`;

      const stagesHtml = IFMG_BETIM_CALENDAR_2026.stages.map(st => {
        const active = todayISO >= st.startISO && todayISO <= st.endISO;
        const done = todayISO > st.endISO;
        return `
          <div class="px-3 py-2 rounded-xl surface-subtle ${active ? 'border-teal-500/45' : ''} ${done ? 'opacity-60' : ''}">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold ${active ? 'text-teal-500' : ''}">${escapeHTML(st.label)}</span>
              ${active ? '<span class="text-[10px] font-medium text-teal-500">Atual</span>' : ''}
            </div>
            <p class="font-mono text-[11px] text-muted tabular-nums mt-0.5">${formatDateBR(st.startISO).slice(0, 5)} – ${formatDateBR(st.endISO).slice(0, 5)}</p>
          </div>`;
      }).join('');

      bodyEl.innerHTML = `
        <div class="space-y-2 pb-3 border-b" style="border-color: var(--border-subtle);">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-[11px] font-semibold text-muted">${escapeHTML(IFMG_BETIM_CALENDAR_2026.title)} · Técnico Integrado</p>
            <div class="flex items-center gap-3 text-[11px]">
              <a href="${escapeHTML(IFMG_BETIM_CALENDAR_2026.pdfIntegradoUrl)}" target="_blank" rel="noopener noreferrer" class="font-medium text-teal-500 hover:underline">PDF Integrado ↗</a>
              <a href="${escapeHTML(IFMG_BETIM_CALENDAR_2026.portalUrl)}" target="_blank" rel="noopener noreferrer" class="text-muted hover:text-teal-500 transition">Portal IFMG ↗</a>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${stagesHtml}</div>
          <p class="text-[11px] text-muted">Superior 2026/1 iniciou em 16/03 · Fim das aulas do Integrado: 18/12/2026.</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-[11px] text-muted">Alertas de aula são silenciados automaticamente nos feriados e recessos abaixo.</p>
          <button type="button" onclick="resetHolidaysToIfmgBetim()" class="text-[11px] font-medium text-teal-500 hover:underline whitespace-nowrap">Carregar padrão IFMG Betim 2026</button>
        </div>
        <form onsubmit="addHolidayFromForm(event)" class="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input id="holiday-date-input" type="date" required value="${escapeHTML(todayISO)}"
            class="sm:col-span-4 px-3 py-2 rounded-xl text-xs surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
          <input id="holiday-name-input" type="text" required maxlength="80" placeholder="Ex.: Recesso Escolar, Emenda..."
            class="sm:col-span-6 px-3 py-2 rounded-xl text-xs surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
          <button type="submit" class="sm:col-span-2 px-3 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">Adicionar</button>
        </form>
        <div class="divide-y divide-hairline max-h-60 overflow-y-auto">${rowsHtml}</div>`;
    }

    function resetHolidaysToIfmgBetim() {
      state.holidays = createDefaultBrazilianHolidays();
      saveState();
      renderAll();
      showToast('Calendário IFMG Campus Betim 2026 carregado!', 'success');
    }

    function addHolidayFromForm(ev) {
      ev.preventDefault();
      const dateISO = document.getElementById('holiday-date-input')?.value.trim() || '';
      const name = document.getElementById('holiday-name-input')?.value.trim() || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO) || !name) return;
      state.holidays = normalizeHolidays([...(state.holidays || []), { id: 'hol_' + uid(), dateISO, name }]);
      saveState();
      renderAll();
      showToast('Feriado/recesso adicionado!', 'success');
    }

    function deleteHolidayById(id) {
      state.holidays = (state.holidays || []).filter(h => h.id !== id);
      saveState();
      renderAll();
    }

    function deleteScheduleSlotFromModal() {
      const id = document.getElementById('sched-id').value.trim();
      if (!id) return;
      state.schedule = (state.schedule || []).filter(s => s.id !== id);
      saveState();
      closeModal('modal-schedule-slot');
      renderAll();
      showToast('Aula removida da grade.', 'info');
    }

    function openSchedulePasteModal() {
      const ta = document.getElementById('sched-paste-input');
      const chk = document.getElementById('sched-paste-replace');
      if (ta) ta.value = '';
      if (chk) chk.checked = false;
      updateSchedulePastePreview();
      openModal('modal-schedule-paste');
      setTimeout(() => ta?.focus(), 40);
    }

    function updateSchedulePastePreview() {
      const ta = document.getElementById('sched-paste-input');
      const box = document.getElementById('sched-paste-preview');
      if (!ta || !box) return;
      const txt = ta.value.trim();
      if (!txt) {
        box.innerHTML = `<p class="text-[11px] text-muted">Cole suas linhas acima para visualizar as aulas reconhecidas antes de importar.</p>`;
        return;
      }
      const parsed = parseSuapScheduleText(txt);
      if (!parsed.length) {
        box.innerHTML = `<p class="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">Nenhum horário reconhecido ainda. Inclua o dia + horário (ex.: <code>Segunda 07:30-09:10 Matemática</code>) ou código SUAP (<code>2M12 Matemática</code>).</p>`;
        return;
      }
      box.innerHTML = `
        <p class="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">${parsed.length} aula(s) reconhecida(s):</p>
        <div class="max-h-44 overflow-y-auto space-y-1 pr-1">
          ${parsed.map(sl => `
            <div class="px-2.5 py-1.5 rounded-lg surface-subtle flex items-center justify-between gap-2 text-[11px]">
              <span class="font-bold truncate">${escapeHTML(SCHEDULE_DAYS.find(d => d.id === sl.day)?.short || '')} · <span class="font-mono">${escapeHTML(sl.start)}–${escapeHTML(sl.end)}</span> · ${escapeHTML(sl.subject)}</span>
              ${sl.room ? `<span class="text-muted shrink-0">${escapeHTML(sl.room)}</span>` : ''}
            </div>`).join('')}
        </div>`;
    }

    function confirmSchedulePasteImport() {
      const ta = document.getElementById('sched-paste-input');
      const replace = Boolean(document.getElementById('sched-paste-replace')?.checked);
      const parsed = parseSuapScheduleText(ta?.value || '');
      if (!parsed.length) {
        showToast('Nenhuma aula reconhecida no texto colado.', 'warn');
        return;
      }
      const base = replace ? [] : (state.schedule || []).slice();
      const existingSigs = new Set(base.map(s => `${s.day}|${s.start}|${s.end}|${s.subject.toLowerCase()}`));
      let added = 0;
      parsed.forEach(sl => {
        const sig = `${sl.day}|${sl.start}|${sl.end}|${sl.subject.toLowerCase()}`;
        if (!existingSigs.has(sig)) {
          const linked = findLinkedSubjectForSlot(sl);
          if (linked) sl.subjectId = linked.id;
          base.push(sl);
          existingSigs.add(sig);
          added++;
        }
      });
      state.schedule = sortScheduleSlots(base);
      saveState();
      closeModal('modal-schedule-paste');
      renderAll();
      showToast(added > 0 ? `${added} aula(s) importada(s) na grade!` : 'Todas as aulas já estavam na grade.', 'success');
    }

    function loadSampleSchedule() {
      const sample = [
        { day: 1, start: '07:30', end: '09:10', subject: 'Matemática Aplicada', room: 'Sala 204', teacher: 'Prof. Ricardo', color: 'teal' },
        { day: 1, start: '09:30', end: '11:10', subject: 'Lógica e Algoritmos', room: 'Lab Info 2', teacher: 'Profa. Camila', color: 'sky' },
        { day: 2, start: '07:30', end: '09:10', subject: 'Física I', room: 'Lab Física', teacher: 'Prof. Henrique', color: 'amber' },
        { day: 2, start: '09:30', end: '11:10', subject: 'Língua Portuguesa', room: 'Sala 108', teacher: 'Profa. Fernanda', color: 'violet' },
        { day: 3, start: '07:30', end: '09:10', subject: 'Matemática Aplicada', room: 'Sala 204', teacher: 'Prof. Ricardo', color: 'teal' },
        { day: 3, start: '09:30', end: '11:10', subject: 'Química Geral', room: 'Lab Química', teacher: 'Prof. André', color: 'emerald' },
        { day: 4, start: '07:30', end: '09:10', subject: 'Lógica e Algoritmos', room: 'Lab Info 2', teacher: 'Profa. Camila', color: 'sky' },
        { day: 4, start: '09:30', end: '11:10', subject: 'História', room: 'Sala 105', teacher: 'Profa. Juliana', color: 'rose' },
        { day: 5, start: '07:30', end: '09:10', subject: 'Física I', room: 'Sala 201', teacher: 'Prof. Henrique', color: 'amber' },
        { day: 5, start: '09:30', end: '11:10', subject: 'Projeto Integrador', room: 'Lab Maker', teacher: 'Prof. Marcos', color: 'emerald' }
      ].map(s => normalizeScheduleSlot(s)).filter(Boolean);

      state.schedule = sortScheduleSlots(sample);
      saveState();
      renderAll();
      showToast('Grade de exemplo carregada! Clique em qualquer aula para editar.', 'success');
    }

    async function requestClearSchedule() {
      const ok = await openConfirmDialog(
        'Limpar Grade Horária',
        'Deseja remover todas as aulas cadastradas na sua grade semanal? Suas notas e tarefas não serão afetadas.'
      );
      if (!ok) return;
      state.schedule = [];
      state.scheduleSyncedAt = '';
      state.scheduleSyncLabel = '';
      saveState();
      renderAll();
      showToast('Grade horária limpa.', 'info');
    }

    const CLOUD_SYNC_OPTIN_KEY = 'radar_cloud_sync_optin_v1';
    const GEMINI_API_KEY_STORAGE = 'radar_gemini_api_key_v1';

    async function performFullDeviceWipe() {
      try {
        if (typeof stopWorkspaceRealtimeListener === 'function') stopWorkspaceRealtimeListener();
        if (typeof firebaseAuth !== 'undefined' && firebaseAuth && typeof firebaseAuthLib !== 'undefined' && firebaseAuthLib) {
          await firebaseAuthLib.signOut(firebaseAuth).catch(() => {});
        }
        if (typeof updateCloudSyncAuthUI === 'function') updateCloudSyncAuthUI(null);
      } catch (e) {}
      state = createInitialState();
      setSessionToken('suap', '');
      setSessionToken('ava', '');
      clearRawSessionKey(SESSION_KEYS.suap);
      clearRawSessionKey(SESSION_KEYS.ava);
      [STORAGE_KEY, CONSENT_KEY, KEEP_24H_PREF_KEY, CLOUD_SYNC_OPTIN_KEY, GEMINI_API_KEY_STORAGE, 'radar_security_pin_v1', 'radar_session_mode_v1'].forEach(k => {
        try { window.localStorage.removeItem(k); } catch (e) {}
        try { window.sessionStorage.removeItem(k); } catch (e) {}
        delete memStore[k];
      });
      try { window.sessionStorage.clear(); } catch (e) {}
      if (typeof caches !== 'undefined' && caches.keys) {
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        } catch (e) {}
      }
      await clearAllStudyFilesVault();
      await clearAllStudyVideosVault();
      suppressCloudAutoPush = true;
      try { saveState(); } finally { suppressCloudAutoPush = false; }
      ['modal-settings', 'modal-connect', 'modal-privacy'].forEach(closeModal);
      applyTheme();
      applyPrivacyMode();
      syncSessionIndicators();
      updateOptionsMenuMeta();
      switchTab('overview');
    }

    async function requestClearAllData() {
      const ok = await openConfirmDialog(
        'Limpar todos os dados',
        'Isso apagará todas as disciplinas, notas, grade horária, tarefas, caderno, cartão do aluno, consentimento, sessões temporárias e cache offline deste navegador. Deseja continuar?'
      );
      if (!ok) return;
      await performFullDeviceWipe();
      showToast('Todos os dados, sessões e cache deste aparelho foram apagados.', 'info');
    }

    /* =========================================================================
       10.5 CONEXÃO POR LOGIN — SUAP (API v2) E AVA (Web Service do Moodle)
            Apenas domínios oficiais *.ifmg.edu.br (ou relay local/HTTPS validado).
       ========================================================================= */
    const SESSION_KEYS = { suap: 'radar_suap_token', ava: 'radar_ava_token' };
    const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
    const KEEP_24H_PREF_KEY = 'radar_keep_login_24h_v1';

    function isInstalledAppMode() {
      try {
        if (window.navigator.standalone === true) return true;
        if (window.matchMedia && (
          window.matchMedia('(display-mode: standalone)').matches ||
          window.matchMedia('(display-mode: fullscreen)').matches ||
          window.matchMedia('(display-mode: minimal-ui)').matches ||
          window.matchMedia('(display-mode: window-controls-overlay)').matches
        )) return true;
        if (document.referrer && document.referrer.startsWith('android-app://')) return true;
      } catch (e) {}
      return false;
    }

    function isMobileDevice() {
      return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    }

    function shouldKeepSession24h() {
      const saved = SafeStorage.get(KEEP_24H_PREF_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
      return isInstalledAppMode() || isMobileDevice();
    }

    function clearRawSessionKey(key) {
      try { window.localStorage.removeItem(key); } catch (e) {}
      try { window.sessionStorage.removeItem(key); } catch (e) {}
      delete memStore[key];
    }

    function getSessionRecord(which) {
      const key = SESSION_KEYS[which];
      if (!key) return null;
      let raw = null;
      try { raw = window.localStorage.getItem(key); } catch (e) {}
      if (!raw) {
        try { raw = window.sessionStorage.getItem(key); } catch (e) {}
      }
      if (!raw) raw = memStore[key] || null;
      if (!raw) return null;

      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.token) {
          if (!parsed.expiresAt || Date.now() >= Number(parsed.expiresAt)) {
            clearRawSessionKey(key);
            return null;
          }
          return { token: String(parsed.token), expiresAt: Number(parsed.expiresAt), method: parsed.method === 'oauth' ? 'oauth' : 'legacy' };
        }
      } catch (e) {
        const expiresAt = Date.now() + SESSION_TTL_MS;
        return { token: String(raw), expiresAt };
      }
      clearRawSessionKey(key);
      return null;
    }

    function getSessionToken(which) {
      const rec = getSessionRecord(which);
      return rec ? rec.token : '';
    }

    function setSessionToken(which, token, opts = {}) {
      const key = SESSION_KEYS[which];
      if (!key) return;
      if (!token) {
        clearRawSessionKey(key);
        syncSessionIndicators();
        return;
      }
      const prev = opts.preserveExpiry ? getSessionRecord(which) : null;
      const method = opts.method || prev?.method || 'legacy';
      const maximumExpiry = Date.now() + SESSION_TTL_MS;
      const requestedExpiry = Number(opts.expiresAt);
      const expiresAt = prev?.expiresAt ?? (Number.isFinite(requestedExpiry) ? Math.min(requestedExpiry, maximumExpiry) : maximumExpiry);
      if (expiresAt <= Date.now()) return;
      const payload = JSON.stringify({ token: String(token), expiresAt, method });

      clearRawSessionKey(key);
      if (method !== 'oauth' && shouldKeepSession24h()) {
        try { window.localStorage.setItem(key, payload); }
        catch (e) { memStore[key] = payload; }
      } else {
        try { window.sessionStorage.setItem(key, payload); }
        catch (e) { memStore[key] = payload; }
      }
      syncSessionIndicators();
    }

    function onKeep24hToggle(checked) {
      SafeStorage.set(KEEP_24H_PREF_KEY, checked ? '1' : '0');
      ['suap', 'ava'].forEach(which => {
        const rec = getSessionRecord(which);
        if (rec) setSessionToken(which, rec.token, { preserveExpiry: true });
      });
      refreshConnectUI();
    }

    function formatSessionRemaining(expiresAt) {
      const diffMs = Math.max(0, Number(expiresAt) - Date.now());
      const mins = Math.ceil(diffMs / 60000);
      if (mins < 60) return `${mins}m`;
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
    }

    function syncSessionIndicators() {
      const hasAny = Boolean(getSessionRecord('suap') || getSessionRecord('ava'));
      const mobDot = document.getElementById('mob-login-active-dot');
      if (mobDot) mobDot.classList.toggle('hidden', !hasAny);
      const hdrDot = document.getElementById('header-session-dot');
      if (hdrDot) {
        hdrDot.classList.toggle('hidden', !hasAny);
      }
    }

    function isRelayContext() {
      return location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    }

    async function relayAlive() {
      if (!isRelayContext()) return false;
      try {
        const r = await fetch('/__ping', { cache: 'no-store' });
        return r.ok;
      } catch (e) { return false; }
    }

    const DIRECT_ORIGINS = { suap: 'https://suap.ifmg.edu.br', ava: 'https://ava.betim.ifmg.edu.br' };

    /**
     * 1. PC com iniciar-radar.bat: usa o relay local (localhost).
     * 2. Relay Online opcional configurado (Cloudflare Worker próprio): validado por isValidRelayUrl.
     * 3. Online / Celular (Modo Direto): o navegador fala DIRETO via HTTPS apenas com domínios oficiais *.ifmg.edu.br.
     */
    async function relayFetch(target, path, opts = {}) {
      if (!DIRECT_ORIGINS[target]) throw new Error('Destino de conexão não autorizado.');
      if (isRelayContext() && await relayAlive()) {
        const headers = Object.assign({ 'X-Radar': '1' }, opts.headers || {});
        const body = opts.body instanceof URLSearchParams ? opts.body.toString() : opts.body;
        try {
          return await fetch(`/relay/${target}${path}`, { method: opts.method || 'GET', headers, body });
        } catch (e) {
          throw new Error('O servidor local parou de responder. Rode "iniciar-radar.bat" novamente.');
        }
      }

      const customRelay = String(state.config.relayUrl || '').trim().replace(/\/+$/, '');
      if (customRelay) {
        if (!isValidRelayUrl(customRelay)) {
          throw new Error('Relay bloqueado por segurança: configure um endereço HTTPS válido ou deixe vazio.');
        }
        const headers = Object.assign({ 'X-Radar': '1' }, opts.headers || {});
        const body = opts.body instanceof URLSearchParams ? opts.body.toString() : opts.body;
        return await fetch(`${customRelay}/relay/${target}${path}`, {
          method: opts.method || 'GET',
          headers,
          body,
          credentials: 'omit',
          cache: 'no-store'
        });
      }

      const targetUrl = DIRECT_ORIGINS[target] + path;
      if (!isTrustedIfmgUrl(targetUrl)) {
        throw new Error('Destino bloqueado: apenas servidores oficiais *.ifmg.edu.br são permitidos.');
      }

      try {
        const isAvaSimplePost = target === 'ava' && (opts.body instanceof URLSearchParams);
        return await fetch(targetUrl, {
          method: opts.method || 'GET',
          headers: isAvaSimplePost ? {} : (opts.headers || {}),
          body: opts.body,
          credentials: 'omit',
          cache: 'no-store'
        });
      } catch (e) {
        if (target === 'ava') {
          throw new Error('O AVA bloqueou o acesso direto do navegador (CORS) ou está fora do ar no momento. No PC use "iniciar-radar.bat", online configure o cloudflare-worker.js nas Configurações, ou baixe o calendário .ics na aba Moodle.');
        }
        throw new Error('Não consegui falar com o SUAP. Verifique sua internet e tente de novo.');
      }
    }

    function setConnMsg(which, text, kind) {
      const el = document.getElementById(`conn-${which}-msg`);
      if (!el) return;
      el.textContent = text || '';
      el.className = 'text-[11px] min-h-[1rem] ' +
        (kind === 'error' ? 'text-rose-500 font-bold' : kind === 'ok' ? 'text-emerald-500 font-bold' : 'text-muted');
    }

    function refreshConnectUI() {
      const keepChk = document.getElementById('conn-keep-24h');
      if (keepChk) keepChk.checked = shouldKeepSession24h();
      const appBadge = document.getElementById('conn-app-mode-badge');
      if (appBadge) appBadge.classList.toggle('hidden', !isInstalledAppMode());

      ['suap', 'ava'].forEach(which => {
        const rec = getSessionRecord(which);
        const has = !!rec;
        const sessEl = document.getElementById(`conn-${which}-session`);
        if (sessEl) {
          sessEl.classList.toggle('hidden', !has);
          if (has) {
            sessEl.textContent = `✓ Ativa (${formatSessionRemaining(rec.expiresAt)} restantes)`;
          }
        }
        document.getElementById(`conn-` + which + `-sync`)?.classList.toggle('hidden', !has);
        document.getElementById(`conn-${which}-out`)?.classList.toggle('hidden', !has);
      });
      syncSessionIndicators();
    }

    const EYE_OPEN_SVG = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_CLOSED_SVG = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

    function togglePasswordVisibility(inputId, btnId) {
      const inp = document.getElementById(inputId);
      const btn = document.getElementById(btnId);
      if (!inp || !btn) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.innerHTML = show ? EYE_CLOSED_SVG : EYE_OPEN_SVG;
      btn.title = show ? 'Ocultar senha' : 'Mostrar senha';
      btn.classList.toggle('text-indigo-400', show);
      btn.classList.toggle('text-muted', !show);
      inp.focus();
    }

    function resetPasswordFieldsVisibility() {
      [
        ['conn-suap-pass', 'toggle-suap-pass'],
        ['conn-ava-pass', 'toggle-ava-pass']
      ].forEach(([inputId, btnId]) => {
        const inp = document.getElementById(inputId);
        const btn = document.getElementById(btnId);
        if (inp) inp.type = 'password';
        if (btn) {
          btn.innerHTML = EYE_OPEN_SVG;
          btn.title = 'Mostrar senha';
          btn.classList.remove('text-indigo-400');
          btn.classList.add('text-muted');
        }
      });
    }

    const CONSENT_KEY = 'radar_estudante_consent_v1';

    function isConsentValidForCurrentPolicy() {
      return Boolean(state.lgpdConsent?.accepted && state.lgpdConsent?.version === POLICY_VERSION);
    }

    function onConsentToggle(checked) {
      if (checked) {
        state.lgpdConsent = { accepted: true, version: POLICY_VERSION, acceptedAt: new Date().toISOString() };
        SafeStorage.set(CONSENT_KEY, POLICY_VERSION);
      } else {
        state.lgpdConsent = normalizeLgpdConsent({});
        SafeStorage.set(CONSENT_KEY, '');
      }
      saveState();
    }

    function revokeLgpdConsent() {
      onConsentToggle(false);
      setSessionToken('suap', '');
      setSessionToken('ava', '');
      SafeStorage.set(CLOUD_SYNC_OPTIN_KEY, '');
      try { window.localStorage.removeItem(CLOUD_SYNC_OPTIN_KEY); } catch (e) {}
      try {
        if (typeof stopWorkspaceRealtimeListener === 'function') stopWorkspaceRealtimeListener();
        if (typeof firebaseAuth !== 'undefined' && firebaseAuth && typeof firebaseAuthLib !== 'undefined' && firebaseAuthLib) {
          firebaseAuthLib.signOut(firebaseAuth).catch(() => {});
        }
        if (typeof updateCloudSyncAuthUI === 'function') updateCloudSyncAuthUI(null);
      } catch (e) {}
      const chk = document.getElementById('conn-consent-chk');
      if (chk) chk.checked = false;
      refreshConnectUI();
      showToast('Consentimento revogado e sessões encerradas.', 'info');
    }

    function hasLoginConsent() {
      return Boolean(document.getElementById('conn-consent-chk')?.checked);
    }

    async function openConnectModal(focus) {
      resetPasswordFieldsVisibility();
      const consentChk = document.getElementById('conn-consent-chk');
      if (consentChk) {
        consentChk.checked = isConsentValidForCurrentPolicy();
      }
      openModal('modal-connect');
      refreshConnectUI();
      const box = document.getElementById('conn-server-status');
      const ok = await relayAlive();
      const customRelay = String(state.config.relayUrl || '').trim();
      if (box) {
        if (ok) {
          box.className = 'text-[11px] font-medium text-emerald-500';
          box.textContent = 'Modo local ativo · SUAP e Moodle liberados';
        } else if (customRelay) {
          box.className = 'text-[11px] font-medium text-emerald-500';
          box.textContent = 'Relay ativo · SUAP e Moodle liberados';
        } else {
          box.className = 'text-[11px] font-medium text-muted';
          box.textContent = 'Conexão direta HTTPS · servidores oficiais IFMG';
        }
      }
      const tokLink = document.getElementById('conn-ava-managetoken-link');
      if (tokLink) {
        tokLink.href = getMoodleBase() + 'user/managetoken.php';
      }
      const avaDetails = document.getElementById('conn-ava-details');
      if (avaDetails && focus === 'ava') {
        avaDetails.open = true;
      }
      const target = (focus === 'ava' && getSessionToken('suap')) ? 'conn-ava-user' : 'conn-suap-user';
      setTimeout(() => document.getElementById(target)?.focus(), 60);
    }

    function copySuapCredsToAva(on) {
      if (!on) return;
      document.getElementById('conn-ava-user').value = document.getElementById('conn-suap-user').value;
      document.getElementById('conn-ava-pass').value = document.getElementById('conn-suap-pass').value;
    }

    function disconnectService(which) {
      setSessionToken(which, '');
      refreshConnectUI();
      setConnMsg(which, 'Sessão encerrada neste navegador.', 'info');
    }


    function setupOfficialSuapAuthorization() {
      const button = document.getElementById('conn-suap-oauth');
      const message = document.getElementById('conn-suap-oauth-status');
      if (!button || !message || !/^https?:$/.test(location.protocol)) return;
      import('./suap-oauth.js').then(oauth => {
        const available = oauth.oauthAvailable();
        button.disabled = !available;
        if (available) message.textContent = 'Você entra na página oficial do IFMG e volta ao Radar.';
        button.onclick = async () => {
          button.disabled = true;
          try {
            await oauth.startSuapOAuth();
          } catch {
            message.textContent = 'Não foi possível iniciar a autorização. Verifique se o navegador permite armazenamento nesta aba.';
            button.disabled = false;
          }
        };

        const result = oauth.takeSuapOAuthResult();
        if (!result) return;
        if (result.error) {
          showToast(result.error, 'info', { duration: 6500 });
          return;
        }
        if (!available || typeof result.accessToken !== 'string' ||
            !/^[A-Za-z0-9._~+/-]{1,8192}=*$/.test(result.accessToken) ||
            !Number.isFinite(result.expiresAt) || result.expiresAt <= Date.now()) return;
        setSessionToken('suap', 'Bearer ' + result.accessToken, { method: 'oauth', expiresAt: result.expiresAt });
        refreshConnectUI();
        showToast('Suap autorizado. Buscando a prévia do boletim…', 'success');
        syncSuapWithSession({ showErrorToast: true });
      }).catch(() => {
        message.textContent = 'A autorização não pôde ser carregada. Reabra o Radar com internet.';
      });
    }

    /* ----- SUAP ----- */
    async function suapApi(path) {
      const session = getSessionRecord('suap');
      const stored = session?.token;
      if (!stored) throw new Error('Sessão do SUAP não encontrada. Entre novamente.');
      const sep = stored.indexOf(' ');
      const scheme = sep > 0 ? stored.slice(0, sep) : 'Bearer';
      const tok = sep > 0 ? stored.slice(sep + 1) : stored;
      const viaOAuth = session.method === 'oauth';
      const call = value => {
        const headers = { Authorization: value, Accept: 'application/json' };
        if (!viaOAuth) return relayFetch('suap', path, { headers });
        const url = new URL(path, DIRECT_ORIGINS.suap);
        if (url.origin !== DIRECT_ORIGINS.suap || !url.pathname.startsWith('/api/v2/')) {
          throw new Error('Rota fora da API oficial do SUAP.');
        }
        return fetch(url, { headers, credentials: 'omit', redirect: 'error', cache: 'no-store' });
      };

      let res = await call(`${scheme} ${tok}`);
      if (!viaOAuth && (res.status === 401 || res.status === 403)) {
        // Alguns SUAPs usam "JWT <token>" e outros "Bearer <token>": tenta o outro formato uma vez
        const alt = `${scheme === 'JWT' ? 'Bearer' : 'JWT'} ${tok}`;
        const res2 = await call(alt);
        if (res2.ok || res2.status === 404) {
          setSessionToken('suap', alt, { preserveExpiry: true });
          res = res2;
        }
      }
      if (viaOAuth && res.status === 403) throw new Error('O SUAP autorizou a conta, mas não liberou acesso a esses dados.');
      if (res.status === 401 || res.status === 403) {
        setSessionToken('suap', '');
        refreshConnectUI();
        throw new Error('Sessão do SUAP expirou ou foi recusada. Entre novamente.');
      }
      if (res.status === 404) return { __notFound: true };
      if (!res.ok) throw new Error(`O SUAP respondeu com erro ${res.status}.`);
      const text = await res.text();
      try { return JSON.parse(text); }
      catch (e) { throw new Error('O SUAP devolveu uma página em vez de dados (sessão inválida?). Entre novamente.'); }
    }

    async function syncAllConnectedSessions() {
      const tasks = [];
      if (getSessionToken('suap')) tasks.push(syncSuapWithSession());
      if (getSessionToken('ava')) tasks.push(syncAvaWithSession({ silent: false }));
      if (!tasks.length) {
        openConnectModal('suap');
        return;
      }
      await Promise.allSettled(tasks);
      scheduleAutoCloudWorkspaceSync(400);
    }

    async function connectSuap(ev) {
      ev.preventDefault();
      if (!hasLoginConsent()) {
        setConnMsg('suap', 'Marque a caixa de ciência dos Termos e Privacidade acima antes de entrar.', 'error');
        return;
      }
      const user = document.getElementById('conn-suap-user').value.trim();
      const pass = document.getElementById('conn-suap-pass').value;
      const linkAva = document.getElementById('conn-suap-link-ava')?.checked !== false;
      if (!user || !pass) { setConnMsg('suap', 'Informe matrícula e senha.', 'error'); return; }
      const btn = document.getElementById('conn-suap-btn');
      btn.disabled = true;
      setConnMsg('suap', linkAva ? 'Entrando no SUAP e interligando AVA/Moodle...' : 'Entrando no SUAP...', 'info');
      try {
        const res = await relayFetch('suap', '/api/v2/autenticacao/token/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ username: user, password: pass })
        });
        const text = await res.text();
        let data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }

        if (res.status === 400 || res.status === 401 || res.status === 403) {
          throw new Error('Matrícula ou senha do SUAP incorretas.');
        }
        if (!res.ok) throw new Error(`O SUAP respondeu com erro ${res.status}.`);

        const tok = data && (data.access || data.token || data.access_token);
        if (!tok) {
          const keys = data && typeof data === 'object' ? Object.keys(data).join(', ') : '';
          const detail = data
            ? `campos recebidos: ${keys || 'nenhum'}${data.detail ? ' • ' + String(data.detail).slice(0, 120) : ''}`
            : 'a resposta não veio em JSON';
          throw new Error(`O SUAP aceitou a conexão, mas não devolveu um token (${detail}).`);
        }
        // "access" => Bearer (SimpleJWT); "token" => JWT (formato antigo do SUAP)
        const scheme = data.access ? 'Bearer' : (data.token ? 'JWT' : 'Bearer');
        setSessionToken('suap', `${scheme} ${tok}`);
        document.getElementById('conn-suap-pass').value = '';
        resetPasswordFieldsVisibility();

        // Pré-preenche o e-mail institucional do Even3 pela matrícula do SUAP se ainda vazio
        const matDigits = user.replace(/\D+/g, '');
        if (!state.even3Email && matDigits.length >= 5 && matDigits.length <= 16) {
          state.even3Email = `${matDigits}@academico.ifmg.edu.br`;
          saveState();
        }

        refreshConnectUI();

        // Sincroniza SUAP (boletim + grade horária + perfil) e interliga AVA/Moodle em paralelo com o mesmo login
        const avaPromise = linkAva
          ? connectAvaWithCredentials(user, pass, { silent: true })
          : Promise.resolve({ ok: false, skipped: true });

        const [, avaResult] = await Promise.all([
          syncSuapWithSession(),
          avaPromise
        ]);

        if (linkAva && avaResult && avaResult.ok) {
          showToast('Tudo interligado! SUAP (notas, horários, perfil) e AVA/Moodle sincronizados.', 'success');
        } else if (linkAva && avaResult && !avaResult.skipped) {
          setConnMsg('ava', avaResult.error || 'AVA não respondeu com o mesmo login. Se usar senha diferente, conecte abaixo.', 'info');
        }
        scheduleAutoCloudWorkspaceSync(500);
        syncPushSettingsToFirestoreIfSignedIn();
      } catch (e) {
        setConnMsg('suap', e.message || 'Falha ao entrar no SUAP.', 'error');
      } finally {
        btn.disabled = false;
      }
    }

    function suapEtapaValue(e) {
      if (e === null || e === undefined) return { nota: null, rec: null, faltas: null, hasRecKey: false, items: [] };
      if (typeof e !== 'object') return { nota: parseNumOrNull(e), rec: null, faltas: null, hasRecKey: false, items: [] };
      const recKey = Object.keys(e).find(k => /recup|^rec/i.test(k));
      const rawItems = e.avaliacoes || e.notas_avaliacoes || e.notas;
      return {
        nota: parseNumOrNull(e.nota),
        rec: recKey ? parseNumOrNull(e[recKey]) : null,
        faltas: e.faltas ?? null,
        hasRecKey: !!recKey,
        items: Array.isArray(rawItems) ? extractItemsFromSuapPayload(rawItems) : []
      };
    }

    async function syncSuapWithSession(opts = {}) {
      const viaOAuth = getSessionRecord('suap')?.method === 'oauth';
      if (opts.silent && viaOAuth) return;
      if (!opts.silent) setConnMsg('suap', 'Buscando períodos e boletim...', 'info');
      try {
        let periods = [];
        const per = await suapApi('/api/v2/minhas-informacoes/meus-periodos-letivos/');
        if (!per.__notFound) periods = Array.isArray(per) ? per : (per.results || []);
        periods = periods
          .map(p => ({ ano: Number(p.ano_letivo), per: Number(p.periodo_letivo) }))
          .filter(p => p.ano && p.per)
          .sort((a, b) => b.ano - a.ano || b.per - a.per);
        if (!periods.length) periods = [{ ano: new Date().getFullYear(), per: 1 }];

        let rows = null;
        let used = null;
        for (const p of periods.slice(0, 3)) {
          for (const base of ['/api/v2/minhas-informacoes/boletim/', '/api/v2/meu-diario/boletim/']) {
            const data = await suapApi(`${base}${p.ano}/${p.per}/`);
            const arr = Array.isArray(data) ? data : (data && data.results) || null;
            if (arr && arr.length) { rows = arr; used = p; break; }
          }
          if (rows) break;
        }
        if (!rows) throw new Error('O SUAP não devolveu disciplinas para os períodos recentes.');

        let anyRecKey = false;
        let totalFaltas = 0;
        let totalCh = 0;
        let stages4 = false;
        let maxApiMedia = 0;
        const preview = rows.map(it => {
          const stages = makeDefaultStages();
          const inlineStages = extractStagesFromSuapDetailPayload(it);
          for (let i = 0; i < 4; i++) {
            const v = suapEtapaValue(it[`nota_etapa_${i + 1}`]);
            if (v.hasRecKey) anyRecKey = true;
            stages[i] = {
              nota: v.nota ?? 0,
              suapGradePosted: v.nota !== null,
              rec: v.rec ?? 0,
              faltas: parseNumOrNull(v.faltas),
              items: v.items.length ? v.items : (inlineStages[i] || [])
            };
            if (i === 3 && v.nota !== null) stages4 = true;
          }
          const mdCand = parseNumOrNull(it.media_disciplina ?? it.media_final_disciplina);
          if (mdCand !== null) maxApiMedia = Math.max(maxApiMedia, mdCand);
          totalFaltas += Number(it.numero_faltas) || 0;
          totalCh += Number(it.carga_horaria) || 0;
          const meta = normalizeSubjectMeta({
            codigoDiario: it.codigo_diario || it.diario || it.id || '',
            cargaHoraria: it.carga_horaria,
            aulasDadas: it.carga_horaria_cumprida ?? it.aulas_dadas,
            faltasTotal: it.numero_faltas,
            freqPct: it.percentual_carga_horaria_frequentada ?? it.percentual_frequencia,
            situacao: it.situacao || '',
            anoLetivo: used.ano,
            periodoLetivo: used.per
          });
          return { included: true, name: cleanIfmgDisciplineName(it.disciplina || it.nome || 'Disciplina'), meta, stages };
        });

        const stageCount = stages4 ? 4 : 3;
        const absPct = totalCh > 0 ? Math.round((totalFaltas / totalCh) * 10000) / 100 : null;

        // Detecta escala ×10 do SUAP: no modelo trimestral IFMG cada etapa vale até ~35 pts e o total anual até 100 pts
        let maxRaw = 0;
        let maxRowSum = 0;
        let rawSample = '';
        preview.forEach(r => {
          let rSum = 0;
          r.stages.forEach((s, idx) => {
            maxRaw = Math.max(maxRaw, s.nota || 0, s.rec || 0);
            if (idx < stageCount) rSum += Math.max(s.nota || 0, s.rec || 0);
            if (!rawSample && s.nota > 0) rawSample = `${r.name}: ${formatCompactBR(s.nota)}`;
          });
          maxRowSum = Math.max(maxRowSum, rSum);
        });
        let scaleNote = '';
        if (maxRaw > 40 || maxRowSum > 105 || maxApiMedia > 105) {
          const factor = (maxRaw / 10 <= 45 && maxRowSum / 10 <= 105) ? 10 : (maxRaw / 100 <= 45 ? 100 : 10);
          preview.forEach(r => r.stages.forEach(s => {
            s.nota = Math.round((s.nota / factor) * 100) / 100;
            s.rec = Math.round((s.rec / factor) * 100) / 100;
            if (Array.isArray(s.items) && s.items.length) {
              const itemsSumMax = s.items.reduce((acc, it) => acc + (parseNumOrNull(it.max) || 0), 0);
              const itemsSumNota = s.items.reduce((acc, it) => acc + (parseNumOrNull(it.nota) || 0), 0);
              if (itemsSumMax > 105 || itemsSumNota > 105) {
                s.items = s.items.map(it => ({
                  ...it,
                  nota: it.nota !== null ? round2(it.nota / factor) : null,
                  max: it.max !== null ? round2(it.max / factor) : null,
                  peso: it.peso !== null && it.peso > 45 ? round2(it.peso / factor) : it.peso
                }));
              }
            }
          }));
          scaleNote = ` Escala ajustada automaticamente (÷${factor}).`;
        }

        // Em checagem silenciosa de segundo plano, preserva qualquer Rec manual que o aluno já tinha se a API não separar Rec
        if (opts.silent && !anyRecKey && state.subjects.length > 0) {
          preview.forEach(r => {
            const ex = state.subjects.find(s => normalizeText(s.name) === normalizeText(r.name));
            if (ex) {
              r.stages.forEach((st, i) => {
                if ((ex.stages[i]?.rec || 0) > 0 && st.rec === 0) {
                  st.rec = ex.stages[i].rec;
                }
              });
            }
          });
        }

        impState.previewRows = preview;
        impState.detectedStages = stageCount;
        impState.detectedCourse = '';
        impState.detectedInfo = `SUAP via login • ${used.ano}/${used.per} • NF/MD descartados`;
        impState.ignoredLinesCount = 0;
        impState.suggestedAbsencePct = absPct;
        impState.applyAbsencePct = absPct !== null;
        impState.absenceHint = (absPct !== null
          ? `Calculado pelas faltas do SUAP: ${formatCompactBR(totalFaltas)} faltas em ${formatCompactBR(totalCh)} de carga horária.`
          : 'Percentual de faltas não informado pela API.') + scaleNote;

        if (opts.silent) {
          confirmBoletimImport(`Login SUAP ${used.ano}/${used.per}`, { silent: true });
          syncScheduleFromSuap({ ano: used.ano, per: used.per, silent: true }).catch(() => {});
          syncStudentProfileFromSuap({ silent: true }).catch(() => {});
          return;
        }

        document.getElementById('imp-absence-pct-input').value = absPct !== null ? formatCompactBR(absPct) : '';
        document.getElementById('imp-apply-absence-chk').checked = impState.applyAbsencePct;
        document.getElementById('imp-absence-hint').textContent = impState.absenceHint;
        document.getElementById('imp-paste-text').value = '';
        document.getElementById('imp-pdf-status').textContent = 'Dados vindos do login do SUAP';
        renderImportPreview();

        const autoApply = !viaOAuth && (document.getElementById('conn-suap-auto-apply')?.checked ?? true);
        closeModal('modal-connect');
        if (autoApply) {
          confirmBoletimImport(`Login SUAP ${used.ano}/${used.per}`);
          // Busca em segundo plano a grade horária, cartão do aluno e distribuição de pontos do SUAP
          syncScheduleFromSuap({ ano: used.ano, per: used.per, silent: true }).catch(() => {});
          syncStudentProfileFromSuap({ silent: true }).catch(() => {});
          syncAllSubjectDetailsFromSuap({ silent: true }).catch(() => {});
          if (!anyRecKey) {
            showToast(`${preview.length} matérias aplicadas! Buscando grade horária e detalhes no SUAP...`, 'info');
          }
        } else {
          openModal('modal-import');
          if (!viaOAuth) {
            syncScheduleFromSuap({ ano: used.ano, per: used.per, silent: true }).catch(() => {});
            syncStudentProfileFromSuap({ silent: true }).catch(() => {});
          }
          showToast(`${preview.length} disciplinas lidas do SUAP! Confira a prévia e confirme.`, 'success');
        }
        setConnMsg('suap', `${preview.length} disciplinas sincronizadas (${used.ano}/${used.per}).`, 'ok');
      } catch (e) {
        const message = e.message || 'Falha ao buscar o boletim.';
        if (!opts.silent) setConnMsg('suap', message, 'error');
        if (opts.showErrorToast) showToast(message, 'warn', { duration: 8500 });
      }
    }

    /** Busca a Grade Horária Semanal diretamente da API v2 do SUAP (turmas-virtuais, meus-horarios e fallback por diário) */
    async function syncScheduleFromSuap(opts = {}) {
      const manual = Boolean(opts.manual);
      const silent = Boolean(opts.silent);
      if (!getSessionToken('suap')) {
        if (manual) {
          openConnectModal('suap');
          showToast('Entre com seu login do SUAP para carregar sua grade horária automaticamente.', 'info');
        }
        return { count: 0, ok: false };
      }

      const btn = document.getElementById('schedule-sync-suap-btn');
      const labelSpan = btn ? btn.querySelector('span') : null;
      if (btn && manual) {
        btn.disabled = true;
        if (labelSpan) labelSpan.textContent = 'Buscando no SUAP...';
      }

      try {
        let periods = [];
        if (opts.ano && opts.per) {
          periods.push({ ano: Number(opts.ano), per: Number(opts.per) });
        }
        const metaPeriod = state.subjects.find(s => s.meta?.anoLetivo && s.meta?.periodoLetivo);
        if (metaPeriod && !periods.some(p => p.ano === metaPeriod.meta.anoLetivo && p.per === metaPeriod.meta.periodoLetivo)) {
          periods.push({ ano: Number(metaPeriod.meta.anoLetivo), per: Number(metaPeriod.meta.periodoLetivo) });
        }
        if (!periods.length) {
          const perResp = await suapApi('/api/v2/minhas-informacoes/meus-periodos-letivos/').catch(() => null);
          const perArr = perResp && !perResp.__notFound ? (Array.isArray(perResp) ? perResp : (perResp.results || [])) : [];
          periods = perArr
            .map(p => ({ ano: Number(p.ano_letivo), per: Number(p.periodo_letivo) }))
            .filter(p => p.ano && p.per)
            .sort((a, b) => b.ano - a.ano || b.per - a.per);
        }
        if (!periods.length) {
          periods = [{ ano: new Date().getFullYear(), per: 1 }];
        }

        async function suapApiPaginated(initialPath, maxPages = 6) {
          const first = await suapApi(initialPath).catch(() => null);
          if (!first || first.__notFound || typeof first !== 'object') return first;
          if (!Array.isArray(first.results) || !first.next) return first;
          const allResults = [...first.results];
          let nextUrl = first.next;
          const visited = new Set([initialPath]);
          let pages = 1;
          while (nextUrl && pages < maxPages) {
            let nextPath = '';
            try {
              const u = new URL(String(nextUrl), 'https://suap.ifmg.edu.br');
              nextPath = u.pathname + u.search;
            } catch (e) {
              nextPath = String(nextUrl);
            }
            if (!nextPath || visited.has(nextPath)) break;
            visited.add(nextPath);
            const pageResp = await suapApi(nextPath).catch(() => null);
            if (!pageResp || pageResp.__notFound || !Array.isArray(pageResp.results) || !pageResp.results.length) break;
            allResults.push(...pageResp.results);
            nextUrl = pageResp.next;
            pages++;
          }
          return Object.assign({}, first, { results: allResults, next: null });
        }

        let extracted = [];
        let usedPeriod = periods[0];
        let turmasFound = [];
        let missingScheduleDiarioIds = new Set();

        for (const p of periods.slice(0, 2)) {
          const routes = [
            `/api/v2/minhas-informacoes/turmas-virtuais/${p.ano}/${p.per}/`,
            `/api/v2/meu-diario/turmas-virtuais/${p.ano}/${p.per}/`,
            `/api/v2/meu-diario/horario/${p.ano}/${p.per}/`,
            `/api/v2/minhas-informacoes/meus-horarios/${p.ano}/${p.per}/`,
            `/api/v2/minhas-informacoes/horarios/${p.ano}/${p.per}/`,
            `/api/v2/edu/meus-horarios/${p.ano}/${p.per}/`,
            `/api/v2/minhas-informacoes/turmas-virtuais/`,
            `/api/v2/minhas-informacoes/meus-horarios/`
          ];
          for (const route of routes) {
            const resp = await suapApiPaginated(route).catch(() => null);
            if (!resp || resp.__notFound || typeof resp !== 'object') continue;
            const rawList = Array.isArray(resp) ? resp : (Array.isArray(resp.results) ? resp.results : []);
            const slots = extractScheduleFromSuapPayload(resp, state.subjects);
            if (slots.length) {
              extracted = slots;
              usedPeriod = p;
              if (rawList.length) {
                turmasFound = rawList;
                // Identifica turmas da lista que vieram sem horário para completar via detalhe individual
                rawList.forEach(t => {
                  if (!t || typeof t !== 'object') return;
                  const id = t.id || t.codigo_diario || t.diario;
                  if (!id) return;
                  const tSlots = extractScheduleFromSuapPayload([t], state.subjects);
                  if (!tSlots.length) missingScheduleDiarioIds.add(String(id));
                });
              }
              break;
            }
            if (rawList.length && !turmasFound.length) {
              turmasFound = rawList;
              usedPeriod = p;
            }
          }
          if (extracted.length) break;
        }

        // Fallback por diário individual: busca todos os diários quando vazio, ou os diários que faltaram (ex.: aulas da tarde/laboratório)
        const diarioIdsToFetch = new Set();
        if (!extracted.length) {
          turmasFound.forEach(t => {
            const id = t && (t.id || t.codigo_diario || t.diario);
            if (id) diarioIdsToFetch.add(String(id));
          });
          state.subjects.forEach(s => {
            if (s.meta?.codigoDiario) diarioIdsToFetch.add(String(s.meta.codigoDiario));
          });
        } else if (missingScheduleDiarioIds.size > 0) {
          missingScheduleDiarioIds.forEach(id => diarioIdsToFetch.add(id));
        }

        if (diarioIdsToFetch.size > 0) {
          const detailPayloads = [];
          for (const diario of Array.from(diarioIdsToFetch).slice(0, 24)) {
            for (const base of ['/api/v2/minhas-informacoes/turma-virtual/', '/api/v2/meu-diario/turmas-virtuais/']) {
              const det = await suapApi(`${base}${encodeURIComponent(diario)}/`).catch(() => null);
              if (det && !det.__notFound && typeof det === 'object') {
                detailPayloads.push(det);
                break;
              }
            }
          }
          if (detailPayloads.length) {
            const extraSlots = extractScheduleFromSuapPayload(detailPayloads, state.subjects);
            if (extraSlots.length) {
              const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
              extracted = mergeContiguousScheduleSlots(dedupeScheduleRawSlots([...extracted, ...extraSlots], norm));
            }
          }
        }

        // Fallback final: aproveita meta.horarios já salvo nas matérias sincronizadas
        if (!extracted.length) {
          const fromMeta = [];
          state.subjects.forEach((s, idx) => {
            if (s.meta?.horarios) {
              fromMeta.push(...parseSuapScheduleField(s.meta.horarios, {
                subject: s.name,
                subjectId: s.id,
                room: '',
                teacher: s.meta.professores || '',
                color: SCHEDULE_COLOR_KEYS[idx % SCHEDULE_COLOR_KEYS.length]
              }));
            }
          });
          if (fromMeta.length) extracted = mergeContiguousScheduleSlots(fromMeta);
        }

        if (!extracted.length) {
          if (manual) {
            showToast('O SUAP não retornou horários cadastrados via API para este período. Você pode colar do SUAP clicando em "Colar".', 'info');
          }
          return { count: 0, ok: false };
        }

        // Mantém aulas adicionadas manualmente pelo aluno e atualiza todas as aulas vindas do SUAP
        const manualSlots = (state.schedule || []).filter(s => s.source !== 'suap');
        const suapSigs = new Set(extracted.map(s => `${s.day}|${s.start}|${s.end}|${s.subject.toLowerCase()}`));
        const keptManual = manualSlots.filter(s => !suapSigs.has(`${s.day}|${s.start}|${s.end}|${s.subject.toLowerCase()}`));

        state.schedule = sortScheduleSlots([...extracted, ...keptManual]);
        state.scheduleSyncedAt = new Date().toISOString();
        state.scheduleSyncLabel = usedPeriod && usedPeriod.ano ? `SUAP • ${usedPeriod.ano}/${usedPeriod.per}` : 'SUAP';
        saveState();
        renderAll();

        if (!silent) {
          showToast(`${extracted.length} horário(s) de aula carregado(s) do SUAP (${usedPeriod.ano}/${usedPeriod.per})!`, 'success');
        }
        return { count: extracted.length, ok: true };
      } catch (e) {
        if (manual) {
          showToast(e.message || 'Não foi possível buscar a grade horária no SUAP.', 'error');
        }
        return { count: 0, ok: false };
      } finally {
        if (btn && manual) {
          btn.disabled = false;
          if (labelSpan) labelSpan.textContent = getSessionToken('suap') ? 'Atualizar do SUAP' : 'Puxar do SUAP';
        }
      }
    }

    /* ----- AVA (Moodle) ----- */
    async function avaCall(fn, params = {}, opts = {}) {
      const token = getSessionToken('ava');
      if (!token) throw new Error('Sessão do AVA não encontrada. Entre novamente.');
      const body = new URLSearchParams(Object.assign({ wstoken: token, wsfunction: fn, moodlewsrestformat: 'json' }, params));
      const res = await relayFetch('ava', '/moodle/webservice/rest/server.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      if (!res.ok) throw new Error(`O AVA respondeu com erro ${res.status}.`);
      const data = await res.json().catch(() => null);
      if (data && data.exception) {
        const code = String(data.errorcode || '');
        if (/invalidtoken/i.test(code) || (!opts.ignoreAccessErrors && /accessexception/i.test(code))) {
          setSessionToken('ava', '');
          refreshConnectUI();
          throw new Error('Sessão do AVA expirou. Entre novamente.');
        }
        throw new Error(data.message || 'O AVA recusou a consulta.');
      }
      return data;
    }

    async function connectAvaWithCredentials(user, pass, { silent = false } = {}) {
      try {
        const body = new URLSearchParams({ username: user, password: pass, service: 'moodle_mobile_app' });
        const res = await relayFetch('ava', '/moodle/login/token.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body
        });
        const data = await res.json().catch(() => null);
        if (!data) throw new Error(`Resposta inesperada do AVA (erro ${res.status}).`);
        if (!data.token) {
          const code = String(data.errorcode || '');
          if (/invalidlogin/i.test(code)) throw new Error('Usuário ou senha do AVA incorretos.');
          if (/servicenotavailable|webservicesnotenabled|enablewsdescription/i.test(code + (data.error || ''))) {
            throw new Error('O AVA do campus não habilita acesso pelo aplicativo móvel. Use "Exportar calendário" (.ics) na aba Moodle.');
          }
          throw new Error(data.error || 'Não foi possível entrar no AVA.');
        }
        setSessionToken('ava', data.token);
        refreshConnectUI();
        await syncAvaWithSession({ silent });
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e.message || 'Falha ao entrar no AVA.' };
      }
    }

    async function connectAva(ev) {
      ev.preventDefault();
      if (!hasLoginConsent()) {
        setConnMsg('ava', 'Marque a caixa de ciência dos Termos e Privacidade acima antes de entrar.', 'error');
        return;
      }
      const user = document.getElementById('conn-ava-user').value.trim();
      const pass = document.getElementById('conn-ava-pass').value;
      if (!user || !pass) { setConnMsg('ava', 'Informe usuário e senha do AVA.', 'error'); return; }
      const btn = document.getElementById('conn-ava-btn');
      btn.disabled = true;
      setConnMsg('ava', 'Entrando no AVA...', 'info');
      try {
        const result = await connectAvaWithCredentials(user, pass, { silent: false });
        if (!result.ok) throw new Error(result.error);
        document.getElementById('conn-ava-pass').value = '';
        resetPasswordFieldsVisibility();
      } catch (e) {
        setConnMsg('ava', e.message || 'Falha ao entrar no AVA.', 'error');
      } finally {
        btn.disabled = false;
      }
    }

    async function connectAvaWithToken(ev) {
      ev.preventDefault();
      if (!hasLoginConsent()) {
        setConnMsg('ava', 'Marque a caixa de ciência dos Termos e Privacidade acima antes de conectar.', 'error');
        return;
      }
      const inp = document.getElementById('conn-ava-token');
      const cleaned = String(inp?.value || '').replace(/\s+/g, '').trim();
      if (!/^[A-Za-z0-9_-]{16,80}$/.test(cleaned)) {
        setConnMsg('ava', 'Cole uma chave válida (32 caracteres de "Moodle mobile web service").', 'error');
        return;
      }
      const btn = document.getElementById('conn-ava-token-btn');
      if (btn) btn.disabled = true;
      setConnMsg('ava', 'Validando chave direto no Web Service do AVA...', 'info');
      const prevToken = getSessionToken('ava');
      try {
        setSessionToken('ava', cleaned);
        const info = await avaCall('core_webservice_get_site_info');
        if (!info || (!info.userid && !info.sitename)) {
          throw new Error('Chave recusada pelo AVA.');
        }
        if (inp) inp.value = '';
        refreshConnectUI();
        await syncAvaWithSession({ silent: false });
        showToast('AVA conectado direto via Chave Mobile!', 'success');
      } catch (e) {
        setSessionToken('ava', prevToken || '');
        refreshConnectUI();
        setConnMsg('ava', e.message || 'Não foi possível validar a chave no AVA.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function syncAvaWithSession(opts = {}) {
      if (!opts.silent) setConnMsg('ava', 'Buscando entregas pendentes...', 'info');
      try {
        const from = Math.floor(Date.now() / 1000) - 14 * 86400; // janela recente (regra ativa: atrasos > 7 dias não ficam pendentes)
        const fetched = [];
        let afterId = 0;
        for (let page = 0; page < 10; page++) {
          const params = { timesortfrom: String(from), limitnum: '50', limittononsuspendedevents: '1' };
          if (afterId) params.aftereventid = String(afterId);
          const data = await avaCall('core_calendar_get_action_events_by_timesort', params);
          const evs = (data && data.events) || [];
          fetched.push(...evs);
          if (evs.length < 50) break;
          afterId = evs[evs.length - 1].id;
        }

        const actionable = fetched.filter(e => !e.action || e.action.actionable !== 0);
        const events = actionable.map(e => {
          const course = (e.course && (e.course.fullname || e.course.shortname)) || '';
          return {
            uidIcs: 'ava-' + e.id,
            title: cleanMoodleEventTitle(e.name || e.activityname || 'Atividade'),
            categories: course,
            dueDate: toLocalISO(new Date((e.timesort || e.timestart) * 1000)),
            description: [course, e.url].filter(Boolean).join(' • ')
          };
        });

        // O que sumiu da lista de pendências dentro da janela ativa (já entregue) => marca como feito
        const returnedUids = new Set(events.map(e => e.uidIcs));
        let autoDone = 0;
        state.tasks.forEach(t => {
          if (
            t.source === 'moodle' &&
            /^ava-/.test(t.uidIcs || '') &&
            !returnedUids.has(t.uidIcs) &&
            t.status !== 'done' &&
            !isMoodleExpiredOver7Days(t)
          ) {
            t.status = 'done';
            autoDone++;
          }
        });

        importMoodleEvents(events, { silent: opts.silent });
        // Puxa também as notas e atividades avaliadas no AVA (disciplina + itens)
        await syncAvaGradesToSubjects({ silent: true }).catch(() => {});
        if (!opts.silent) {
          closeModal('modal-connect');
          const activeEvents = events.filter(e => daysUntil(e.dueDate) >= -AVA_MAX_OVERDUE_DAYS);
          const overdue = activeEvents.filter(e => daysUntil(e.dueDate) < 0).length;
          const avaCoursesCount = (state.avaGrades || []).length;
          setConnMsg('ava', `${activeEvents.length} pendência(s) no AVA${overdue ? `, ${overdue} atrasada(s)` : ''}${avaCoursesCount ? ` · notas de ${avaCoursesCount} disciplina(s)` : ''}.`, 'ok');
          switchTab('moodle');
        }
      } catch (e) {
        if (!opts.silent) setConnMsg('ava', e.message || 'Falha ao buscar pendências do AVA.', 'error');
      }
    }

    const COURSE_MATCH_STOPWORDS = new Set([
      'de', 'da', 'do', 'dos', 'das', 'e', 'em', 'para', 'com', 'a', 'o', 'as', 'os',
      'no', 'na', 'nos', 'nas', 'ao', 'aos', 'por', 'ifmg', 'betim', 'campus', 'turma',
      'ano', 'serie', 'integrado', 'tecnico', 'medio', 'graduacao', 'engenharia', 'em'
    ]);

    function tokenizeCourseName(raw) {
      return normalizeText(raw || '')
        .replace(/\b20\d{2}(?:[./-]\d)?\b/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(tok => tok.length >= 2 && !/^\d+$/.test(tok) && !COURSE_MATCH_STOPWORDS.has(tok));
    }

    function matchMoodleCourseToSubject(courseName, subjects) {
      if (!courseName || !Array.isArray(subjects) || !subjects.length) return null;
      const normCourse = normalizeText(courseName);
      const courseTokens = new Set(tokenizeCourseName(courseName));
      if (!courseTokens.size) return null;

      let bestSubj = null;
      let bestScore = 0;

      for (const subj of subjects) {
        const normSubj = normalizeText(subj.name || '');
        if (!normSubj) continue;
        if (normCourse === normSubj) return subj;

        const subjTokens = tokenizeCourseName(subj.name || '');
        if (!subjTokens.length) continue;

        let hits = 0;
        for (const tok of subjTokens) {
          if (courseTokens.has(tok)) hits++;
          else if (tok.length >= 4 && [...courseTokens].some(ct => ct.startsWith(tok) || tok.startsWith(ct))) hits += 0.85;
        }
        const coverage = hits / subjTokens.length;
        const precision = hits / courseTokens.size;
        let score = coverage * 0.72 + precision * 0.28;
        if (normSubj.length >= 5 && normCourse.includes(normSubj)) score = Math.max(score, 0.92);

        if (score > bestScore) {
          bestScore = score;
          bestSubj = subj;
        }
      }

      return bestScore >= 0.58 ? bestSubj : null;
    }

    function inferStageIdxFromUnixDate(unixSec, stagesCount = 3) {
      const ts = Number(unixSec) || 0;
      if (!ts) return 0;
      const d = new Date(ts * 1000);
      if (isNaN(d.getTime())) return 0;
      const m = d.getMonth() + 1;
      if (stagesCount === 4) {
        if (m <= 4) return 0;
        if (m <= 6) return 1;
        if (m <= 9) return 2;
        return 3;
      }
      if (m <= 5) return 0;
      if (m <= 9) return 1;
      return 2;
    }

    function stripHtmlToPlain(raw) {
      return String(raw || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function parseMoodleGradeNumber(rawVal, formattedStr) {
      if (rawVal !== null && rawVal !== undefined && rawVal !== '') {
        const n = Number(rawVal);
        if (Number.isFinite(n)) return round2(n);
      }
      const clean = stripHtmlToPlain(formattedStr);
      if (!clean || /^[-–—]+$/.test(clean) || /%/.test(clean)) return null;
      const m = clean.match(/-?\d+(?:[.,]\d+)?/);
      if (!m) return null;
      const n = Number(m[0].replace(',', '.'));
      return Number.isFinite(n) ? round2(n) : null;
    }

    async function syncAvaGradesToSubjects(opts = {}) {
      const silent = opts.silent !== false;
      if (!getSessionToken('ava')) {
        if (!silent) showToast('Conecte o AVA/Moodle primeiro para puxar suas notas do AVA.', 'info');
        return { coursesCount: 0 };
      }

      const moodleBtn = document.getElementById('moodle-sync-grades-btn');
      if (!silent && moodleBtn) { moodleBtn.disabled = true; moodleBtn.textContent = 'Buscando...'; }

      try {
        const siteInfo = await avaCall('core_webservice_get_site_info', {}, { ignoreAccessErrors: true }).catch(() => null);
        const userid = Number(siteInfo?.userid) || 0;
        if (!userid) {
          if (!silent) showToast('Não consegui identificar seu usuário no AVA.', 'warn');
          return { coursesCount: 0 };
        }

        const [courses, overviewRes] = await Promise.all([
          avaCall('core_enrol_get_users_courses', { userid: String(userid) }, { ignoreAccessErrors: true }).catch(() => null),
          avaCall('gradereport_overview_get_course_grades', { userid: String(userid) }, { ignoreAccessErrors: true }).catch(() => null)
        ]);

        if (!Array.isArray(courses) || !courses.length) {
          if (!silent) showToast('Nenhuma disciplina encontrada no AVA para esta conta.', 'info');
          return { coursesCount: 0 };
        }

        const overviewByCourseId = new Map();
        if (Array.isArray(overviewRes?.grades)) {
          overviewRes.grades.forEach(g => {
            if (g && g.courseid != null) overviewByCourseId.set(String(g.courseid), g);
          });
        }

        const stagesCount = state.config.stages === 4 ? 4 : 3;
        const syncedCourses = [];
        const nowIso = new Date().toISOString();

        for (const course of courses) {
          const courseId = String(course.id || '');
          if (!courseId) continue;
          const courseLabel = String(course.fullname || course.shortname || '').trim() || 'Disciplina AVA';
          const shortName = String(course.shortname || '').trim();

          const report = await avaCall(
            'gradereport_user_get_grade_items',
            { courseid: courseId, userid: String(userid) },
            { ignoreAccessErrors: true }
          ).catch(() => null);

          const userGrades = Array.isArray(report?.usergrades) ? report.usergrades : [];
          const gradeItems = userGrades.flatMap(ug => Array.isArray(ug?.gradeitems) ? ug.gradeitems : []);

          const courseSummaryItem = gradeItems.find(gi => gi && gi.itemtype === 'course');
          const overviewItem = overviewByCourseId.get(courseId);

          const courseTotal =
            parseMoodleGradeNumber(courseSummaryItem?.graderaw, courseSummaryItem?.gradeformatted) ??
            parseMoodleGradeNumber(overviewItem?.rawgrade, overviewItem?.grade);
          const courseMax = Number(courseSummaryItem?.grademax) > 0 ? round2(Number(courseSummaryItem.grademax)) : null;
          const courseGradeText = stripHtmlToPlain(courseSummaryItem?.gradeformatted || overviewItem?.grade || '');

          const items = [];
          for (const gi of gradeItems) {
            if (!gi || !gi.itemname) continue;
            if (gi.itemtype === 'course' || gi.itemtype === 'category') continue;
            const rawNota = parseMoodleGradeNumber(gi.graderaw, gi.gradeformatted);
            const rawMax = Number(gi.grademax) > 0 ? round2(Number(gi.grademax)) : null;
            const gradeText = stripHtmlToPlain(gi.gradeformatted || '');
            if (rawNota === null && rawMax === null && (!gradeText || gradeText === '-')) continue;

            const unixDate = Number(gi.gradedategraded) || Number(gi.gradedatesubmitted) || 0;
            const stageIdx = inferStageIdxFromUnixDate(unixDate, stagesCount);
            const dateStr = unixDate
              ? new Date(unixDate * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
              : '';
            const rawTitle = stripHtmlToPlain(gi.itemname);
            const cleanTitle = cleanMoodleEventTitle(rawTitle).slice(0, 120) || 'Atividade AVA';
            const feedback = stripHtmlToPlain(gi.feedback || '').slice(0, 160);

            items.push({
              id: String(gi.id || normalizeText(cleanTitle)),
              title: cleanTitle,
              module: String(gi.itemmodule || ''),
              nota: rawNota,
              max: rawMax,
              gradeText,
              dateStr,
              stageIdx,
              feedback
            });
          }

          const hasAnyGradeInfo = items.length > 0 || courseTotal !== null || (courseGradeText && courseGradeText !== '-');
          if (!hasAnyGradeInfo) continue;

          syncedCourses.push({
            courseId,
            courseName: courseLabel,
            shortName,
            subjectId: '',
            courseTotal,
            courseMax,
            courseGradeText,
            syncedAt: nowIso,
            items
          });
        }

        syncedCourses.sort((a, b) => {
          const aHas = (a.courseTotal !== null || a.items.some(i => i.nota !== null)) ? 1 : 0;
          const bHas = (b.courseTotal !== null || b.items.some(i => i.nota !== null)) ? 1 : 0;
          if (bHas !== aHas) return bHas - aHas;
          return a.courseName.localeCompare(b.courseName, 'pt-BR');
        });
        state.avaGrades = syncedCourses;
        saveState();
        renderMoodleTab();

        const totalAvaGraded = syncedCourses.reduce((acc, c) => acc + c.items.filter(i => i.nota !== null).length, 0);
        if (!silent) {
          if (syncedCourses.length > 0) {
            showToast(`Notas de ${syncedCourses.length} disciplina(s) do AVA atualizadas (${totalAvaGraded} atividade(s) com nota).`, 'success');
          } else {
            showToast('Nenhuma nota encontrada no AVA até o momento.', 'info');
          }
        }
        return { coursesCount: syncedCourses.length };
      } finally {
        if (!silent && moodleBtn) { moodleBtn.disabled = false; moodleBtn.textContent = 'Atualizar notas'; }
      }
    }

    /* =========================================================================
       10.6 NOTIFICADOR DE ALTERAÇÕES NO CELULAR (SUAP NOTAS + MOODLE AVA)
       ========================================================================= */
    const NOTIF_ICON_DATA = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'%3E%3Crect width='192' height='192' rx='42' fill='%234f46e5'/%3E%3Ccircle cx='96' cy='96' r='60' fill='none' stroke='white' stroke-width='12'/%3E%3Ccircle cx='96' cy='96' r='26' fill='none' stroke='white' stroke-width='12'/%3E%3Cpath d='M96 96L141 51' stroke='%2334d399' stroke-width='15' stroke-linecap='round'/%3E%3C/svg%3E";
    let bgCheckTimer = null;
    let lastBgCheckAt = 0;

    function getNotificationPermissionState() {
      if (!('Notification' in window)) return 'unsupported';
      return Notification.permission; // 'granted' | 'denied' | 'default'
    }

    async function fireNativeDeviceNotification(title, body, tab = 'overview') {
      try {
        if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      } catch (e) {}

      if (getNotificationPermissionState() !== 'granted') return;
      const options = {
        body,
        icon: NOTIF_ICON_DATA,
        badge: NOTIF_ICON_DATA,
        tag: `radar-${tab}-${Date.now()}`,
        vibrate: [120, 60, 120],
        data: { tab }
      };

      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && reg.showNotification) {
            await reg.showNotification(title, options);
            return;
          }
        }
      } catch (e) {}

      try {
        const n = new Notification(title, options);
        n.onclick = () => {
          window.focus();
          switchTab(tab);
          n.close();
        };
      } catch (e) {}
    }

    function pushChangeNotification({ kind = 'suap', title, body, tab = 'overview', silentNative = false }) {
      if (!Array.isArray(state.notifications)) state.notifications = [];
      state.notifications.unshift({
        id: uid(),
        kind,
        title,
        body,
        tab,
        at: new Date().toISOString(),
        read: false
      });
      if (state.notifications.length > 40) state.notifications.length = 40;
      saveState();
      syncHeaderAndBadges();

      if (!silentNative) {
        fireNativeDeviceNotification(title, body, tab);
        showToast(body ? `${title} — ${body}` : title, 'info');
      }
      if (!document.getElementById('modal-notifications')?.classList.contains('hidden')) {
        renderNotificationsModal();
      }
    }

    /** Diferença exata em dias locais entre isoDate e nowDate (0 = hoje, 1 = amanhã) */
    function daysBetweenLocalDates(isoDate, nowDate = new Date()) {
      if (!isoDate) return 999;
      const base = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
      const [y, m, d] = String(isoDate).split('-').map(Number);
      if (!y || !m || !d) return 999;
      return Math.round((new Date(y, m - 1, d) - base) / 86400000);
    }

    /** Retorna entregas pendentes do Moodle faltando exatamente 1 dia (amanhã) */
    function findMoodleDueInOneDay(tasks, nowDate = new Date()) {
      if (!Array.isArray(tasks)) return [];
      return tasks.filter(t => {
        if (!t || t.status === 'done' || t.source !== 'moodle') return false;
        return daysBetweenLocalDates(t.dueDate, nowDate) === 1;
      });
    }

    /** Chave determinística da semana ISO (ex: 2026-W18) para deduplicar o resumo de domingo */
    function getIsoWeekKey(nowDate = new Date()) {
      const d = new Date(Date.UTC(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()));
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
      return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }

    /** Verifica se chegou o horário do resumo semanal automático (domingo à noite, 1x por semana) */
    function isSundayEveningDigestDue(nowDate = new Date(), targetHour = 19, lastKey = '') {
      if (!nowDate || typeof nowDate.getDay !== 'function' || isNaN(nowDate.getTime())) return false;
      const clampedHour = Number.isInteger(Number(targetHour))
        ? Math.max(17, Math.min(22, Number(targetHour)))
        : 19;
      if (nowDate.getDay() !== 0) return false;
      if (nowDate.getHours() < clampedHour) return false;
      return lastKey !== getIsoWeekKey(nowDate);
    }

    /** Compila o resumo semanal automático dos próximos 7 dias (provas, Moodle e matérias abaixo da meta) */
    function buildWeeklySundayDigest(appState, nowDate = new Date()) {
      const tasks = Array.isArray(appState?.tasks) ? appState.tasks : [];
      const subjects = Array.isArray(appState?.subjects) ? appState.subjects : [];
      const stagesCount = appState?.config?.stages === 4 ? 4 : 3;
      const meta = Number(appState?.config?.meta) || 60;
      const weekKey = getIsoWeekKey(nowDate);

      const moodleNext7 = [];
      const examsNext7 = [];
      const otherNext7 = [];
      let overdueCount = 0;

      for (const t of tasks) {
        if (!t || t.status === 'done') continue;
        const diff = daysBetweenLocalDates(t.dueDate, nowDate);
        if (diff < 0) {
          if (t.source !== 'moodle' || diff >= -AVA_MAX_OVERDUE_DAYS) overdueCount++;
          continue;
        }
        if (diff <= 7) {
          const isExam = /prova|avalia|simulado|exame|teste/i.test(`${t.category || ''} ${t.title || ''}`);
          if (t.source === 'moodle') moodleNext7.push({ task: t, diff });
          else if (isExam) examsNext7.push({ task: t, diff });
          else otherNext7.push({ task: t, diff });
        }
      }

      moodleNext7.sort((a, b) => a.diff - b.diff);
      examsNext7.sort((a, b) => a.diff - b.diff);

      let belowMetaCount = 0;
      for (const subj of subjects) {
        let total = 0;
        let hasAnyGrade = false;
        for (let i = 0; i < stagesCount; i++) {
          const st = (subj.stages && subj.stages[i]) || { nota: 0, rec: 0 };
          if ((st.nota || 0) > 0 || (st.rec || 0) > 0) hasAnyGrade = true;
          total += evaluateTrimester(st).effective;
        }
        if (hasAnyGrade && total < meta) belowMetaCount++;
      }

      const totalUpcoming = moodleNext7.length + examsNext7.length + otherNext7.length;
      const intensity = totalUpcoming >= 5 || examsNext7.length >= 2
        ? 'Semana intensa'
        : totalUpcoming >= 2
          ? 'Semana moderada'
          : 'Semana tranquila';

      const parts = [];
      if (moodleNext7.length > 0) {
        const first = moodleNext7[0];
        const firstWhen = first.diff === 0 ? 'hoje' : first.diff === 1 ? 'amanhã' : `em ${first.diff}d`;
        parts.push(`${moodleNext7.length} entrega${moodleNext7.length > 1 ? 's' : ''} no Moodle (próxima: ${first.task.title} · ${firstWhen})`);
      }
      if (examsNext7.length > 0) {
        parts.push(`${examsNext7.length} prova${examsNext7.length > 1 ? 's' : ''} nos próximos 7 dias`);
      }
      if (otherNext7.length > 0) {
        parts.push(`${otherNext7.length} tarefa${otherNext7.length > 1 ? 's' : ''} agendada${otherNext7.length > 1 ? 's' : ''}`);
      }
      if (overdueCount > 0) {
        parts.push(`${overdueCount} pendente${overdueCount > 1 ? 's' : ''} em atraso`);
      }
      if (belowMetaCount > 0) {
        parts.push(`${belowMetaCount} disciplina${belowMetaCount > 1 ? 's' : ''} abaixo da meta (${meta} pts)`);
      }

      const body = parts.length > 0
        ? `${intensity}: ${parts.join(' • ')}.`
        : `${intensity}: nenhuma entrega ou prova marcada para os próximos 7 dias. Bom momento para adiantar revisões.`;

      return {
        title: 'Resumo Semanal · Domingo à Noite',
        body,
        moodleCount: moodleNext7.length,
        examCount: examsNext7.length,
        otherCount: otherNext7.length,
        overdueCount,
        belowMetaCount,
        totalUpcoming,
        intensity,
        weekKey
      };
    }

    /** Compara boletim anterior × boletim novo e dispara push quando aparecer nota nova, recuperação ou falta alterada */
    function detectAndNotifyBoletimChanges(prevSubjects, prevAbsPct, nextSubjects, nextAbsPct) {
      if (state.notifPrefs?.grades === false) return;
      if (!prevSubjects || prevSubjects.length === 0) return; // 1ª sincronização não gera falso alarme

      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const meta = state.config.meta;
      const changes = [];
      let hasBrandNewGrade = false;

      for (const nextSubj of nextSubjects) {
        const prevSubj = prevSubjects.find(p => normalizeText(p.name) === normalizeText(nextSubj.name));
        if (!prevSubj) continue;

        let prevTotal = 0;
        let nextTotal = 0;
        const stageDiffs = [];

        for (let i = 0; i < stagesCount; i++) {
          const pSt = prevSubj.stages[i] || { nota: 0, rec: 0 };
          const nSt = nextSubj.stages[i] || { nota: 0, rec: 0 };
          prevTotal += evaluateTrimester(pSt).effective;
          nextTotal += evaluateTrimester(nSt).effective;

          if (Math.abs((nSt.nota || 0) - (pSt.nota || 0)) >= 0.05) {
            if ((pSt.nota || 0) === 0 && (nSt.nota || 0) > 0) hasBrandNewGrade = true;
            stageDiffs.push(`${getPeriodName(i, stagesCount)}: ${formatNumBR(pSt.nota)} → ${formatNumBR(nSt.nota)}`);
          }
          if (Math.abs((nSt.rec || 0) - (pSt.rec || 0)) >= 0.05) {
            if ((pSt.rec || 0) === 0 && (nSt.rec || 0) > 0) hasBrandNewGrade = true;
            stageDiffs.push(`Rec ${getPeriodName(i, stagesCount)}: ${formatNumBR(pSt.rec)} → ${formatNumBR(nSt.rec)}`);
          }
        }

        if (stageDiffs.length > 0) {
          const newlyApproved = prevTotal < meta && nextTotal >= meta;
          changes.push(`${nextSubj.name} (${stageDiffs.join(', ')}${newlyApproved ? ' • Aprovado!' : ` • Total: ${formatNumBR(nextTotal)}`})`);
        }
      }

      if (changes.length > 0) {
        const title = changes.length === 1
          ? (hasBrandNewGrade ? 'Nota nova lançada no SUAP' : 'Nota alterada no SUAP')
          : `${changes.length} disciplinas com notas novas no SUAP`;
        pushChangeNotification({
          kind: 'suap',
          title,
          body: changes.slice(0, 2).join(' | ') + (changes.length > 2 ? ` (+${changes.length - 2})` : ''),
          tab: 'suap'
        });
        syncPushSettingsToFirestoreIfSignedIn();
      }

      if (Number.isFinite(prevAbsPct) && Number.isFinite(nextAbsPct) && Math.abs(nextAbsPct - prevAbsPct) >= 0.1) {
        pushChangeNotification({
          kind: 'suap',
          title: 'Frequência atualizada no SUAP',
          body: `Faltas gerais passaram de ${formatCompactBR(prevAbsPct)}% para ${formatCompactBR(nextAbsPct)}%.`,
          tab: 'suap'
        });
      }
    }

    /** Dispara push dedicado quando faltar 1 dia para entrega do Moodle e lembrete para entregas de hoje */
    function checkDailyDueReminders(nowDate = new Date()) {
      const todayISO = toLocalISO(nowDate);
      let fired = false;

      // 1) Push dedicado: faltando exatamente 1 dia para entrega no Moodle
      if (state.notifPrefs?.moodle1Day !== false && state.notifPrefs?.lastMoodle1DayKey !== todayISO) {
        const moodleTomorrow = findMoodleDueInOneDay(state.tasks, nowDate);
        if (moodleTomorrow.length > 0) {
          state.notifPrefs.lastMoodle1DayKey = todayISO;
          saveState();
          const sample = moodleTomorrow.slice(0, 2).map(t => `${t.title} (${formatDateBR(t.dueDate)})`).join(' • ');
          const extra = moodleTomorrow.length > 2 ? ` (+${moodleTomorrow.length - 2})` : '';
          pushChangeNotification({
            kind: 'moodle',
            title: moodleTomorrow.length === 1
              ? 'Falta 1 dia · Entrega no Moodle'
              : `Falta 1 dia · ${moodleTomorrow.length} entregas no Moodle`,
            body: `${sample}${extra}`,
            tab: 'moodle'
          });
          fired = true;
        }
      }

      // 2) Entregas vencendo hoje (Moodle ou provas/tarefas)
      if (state.notifPrefs?.moodle !== false && state.notifPrefs?.lastDueReminderDate !== todayISO) {
        const dueToday = (state.tasks || []).filter(t => {
          if (!t || t.status === 'done') return false;
          return daysBetweenLocalDates(t.dueDate, nowDate) === 0;
        });
        if (dueToday.length > 0) {
          state.notifPrefs.lastDueReminderDate = todayISO;
          saveState();
          const sample = dueToday.slice(0, 2).map(t => `${t.title} (Hoje)`).join(' • ');
          pushChangeNotification({
            kind: 'moodle',
            title: dueToday.length === 1 ? 'Entrega vence hoje' : `${dueToday.length} entregas vencem hoje`,
            body: sample,
            tab: dueToday[0].source === 'moodle' ? 'moodle' : 'overview'
          });
          fired = true;
        }
      }

      return fired;
    }

    /** Dispara o resumo semanal automático todo domingo à noite (1x por semana ISO) */
    function checkWeeklySundayDigest(nowDate = new Date(), { forcePreview = false } = {}) {
      const targetHour = Number(state.notifPrefs?.weeklyDigestHour) || 19;
      const lastKey = state.notifPrefs?.lastWeeklyDigestKey || '';
      const shouldRun = forcePreview || (
        state.notifPrefs?.weeklyDigest !== false &&
        isSundayEveningDigestDue(nowDate, targetHour, lastKey)
      );
      if (!shouldRun) return null;

      const digest = buildWeeklySundayDigest(state, nowDate);
      if (!forcePreview) {
        state.notifPrefs.lastWeeklyDigestKey = digest.weekKey;
        saveState();
      }
      pushChangeNotification({
        kind: 'weekly',
        title: digest.title,
        body: digest.body,
        tab: 'overview'
      });
      return digest;
    }

    function previewWeeklySundayDigest() {
      return checkWeeklySundayDigest(new Date(), { forcePreview: true });
    }

    async function enableDeviceNotifications() {
      if (!('Notification' in window)) {
        if (/(iphone|ipad|ipod)/i.test(navigator.userAgent)) {
          showToast('No iPhone: instale na Tela de Início (Compartilhar → Adicionar à Tela de Início) para liberar notificações push no iOS.', 'warn');
        } else {
          showToast('Este navegador não suporta notificações nativas, mas os alertas ficam salvos no sino.', 'warn');
        }
        renderNotificationsModal();
        return;
      }

      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready;
            if (reg && 'periodicSync' in reg) {
              await reg.periodicSync.register('radar-check-updates', { minInterval: 15 * 60 * 1000 }).catch(() => {});
            }
          }
        } catch (e) {}
        ensureFirebaseMessaging().catch(() => {});
        syncPushSettingsToFirestoreIfSignedIn();
        await fireNativeDeviceNotification('Push ativado no Radar do Estudante', 'Você receberá alertas de notas do SUAP, entregas do Moodle (1 dia antes) e resumo de domingo.', 'overview');
        showToast('Notificações push ativadas neste aparelho.', 'success');
      } else {
        showToast('Permissão negada no navegador. Libere Notificações nas configurações do site se desejar alertas na tela.', 'warn');
      }
      renderNotificationsModal();
    }

    async function sendTestNotification() {
      pushChangeNotification({
        kind: 'fcm',
        title: 'Teste de Push · Radar do Estudante',
        body: 'Notificações configuradas: SUAP, Moodle (1 dia antes) e resumo semanal de domingo.',
        tab: 'overview'
      });
    }

    function saveNotifPrefsFromUI() {
      const hourVal = Number(document.getElementById('notif-weekly-hour')?.value);
      state.notifPrefs = {
        ...state.notifPrefs,
        grades: Boolean(document.getElementById('notif-chk-grades')?.checked),
        moodle1Day: Boolean(document.getElementById('notif-chk-moodle-1d')?.checked),
        moodle: Boolean(document.getElementById('notif-chk-moodle')?.checked),
        weeklyDigest: Boolean(document.getElementById('notif-chk-weekly')?.checked),
        weeklyDigestHour: Number.isInteger(hourVal) && hourVal >= 17 && hourVal <= 22 ? hourVal : 19,
        intervalMin: Number(document.getElementById('notif-interval-select')?.value) || 0,
        lastDueReminderDate: state.notifPrefs?.lastDueReminderDate || '',
        lastMoodle1DayKey: state.notifPrefs?.lastMoodle1DayKey || '',
        lastWeeklyDigestKey: state.notifPrefs?.lastWeeklyDigestKey || ''
      };
      saveState();
      setupBackgroundCheckTimer();
      syncPushSettingsToFirestoreIfSignedIn();
    }

    async function runSilentBackgroundCheck(forceManual = false) {
      const now = Date.now();
      if (!forceManual && now - lastBgCheckAt < 90 * 1000) return;
      lastBgCheckAt = now;

      const hasSuap = !!getSessionToken('suap');
      const hasAva = !!getSessionToken('ava');
      if (!hasSuap && !hasAva) {
        if (forceManual) {
          showToast('Conecte primeiro sua sessão em Conectar para verificar novidades automaticamente.', 'warn');
        }
        return;
      }

      if (forceManual) showToast('Conferindo novidades no SUAP e Moodle...', 'info');
      const beforeCount = (state.notifications || []).length;

      if (hasSuap && state.notifPrefs?.grades !== false) {
        await syncSuapWithSession({ silent: true });
      }
      if (hasAva && (state.notifPrefs?.moodle !== false || state.notifPrefs?.moodle1Day !== false)) {
        await syncAvaWithSession({ silent: true });
      }

      checkDailyDueReminders();
      checkWeeklySundayDigest();

      const afterCount = (state.notifications || []).length;
      if (forceManual && afterCount === beforeCount) {
        showToast('Tudo atualizado! Nenhuma alteração nova desde a última checagem.', 'success');
      }
      if (!document.getElementById('modal-notifications')?.classList.contains('hidden')) {
        renderNotificationsModal();
      }
    }

    function setupBackgroundCheckTimer() {
      if (bgCheckTimer) {
        clearInterval(bgCheckTimer);
        bgCheckTimer = null;
      }
      const mins = Number(state.notifPrefs?.intervalMin) || 0;
      if (mins > 0) {
        bgCheckTimer = setInterval(() => {
          runSilentBackgroundCheck(false);
        }, mins * 60 * 1000);
      }
    }

    function openNotificationsModal() {
      (state.notifications || []).forEach(n => { n.read = true; });
      saveState();
      syncHeaderAndBadges();
      renderNotificationsModal();
      openModal('modal-notifications');
    }

    function onClickNotifItem(tab) {
      closeModal('modal-notifications');
      switchTab(tab || 'overview');
    }

    function clearNotificationsHistory() {
      state.notifications = [];
      saveState();
      syncHeaderAndBadges();
      renderNotificationsModal();
    }

    function renderNotificationsModal() {
      const perm = getNotificationPermissionState();
      const hasSession = !!getSessionToken('suap') || !!getSessionToken('ava');
      const banner = document.getElementById('notif-perm-banner');

      if (banner) {
        let permHtml = '';
        if (perm === 'granted') {
          permHtml = `<p class="font-extrabold text-emerald-500">Push ativo neste dispositivo</p>
            <p class="text-[11px] text-muted">Sessão SUAP/AVA: <strong>${hasSession ? 'Conectada (monitorando)' : 'Desconectada — entre em Conectar'}</strong></p>`;
        } else if (perm === 'denied') {
          permHtml = `<p class="font-extrabold text-rose-500">Permissão de notificação bloqueada</p>
            <p class="text-[11px] text-muted">Libere <strong>Notificações</strong> nas configurações do site (cadeado na barra de endereço).</p>`;
        } else if (perm === 'unsupported') {
          permHtml = `<p class="font-extrabold text-amber-500">Notificações nativas indisponíveis neste navegador</p>
            <p class="text-[11px] text-muted">No iPhone, adicione à Tela de Início para liberar push no iOS. O histórico abaixo segue ativo.</p>`;
        } else {
          permHtml = `<p class="font-extrabold text-indigo-500">Ative o Push no dispositivo</p>
            <p class="text-[11px] text-muted">Receba alertas imediatos de notas no SUAP, 1 dia antes de entregas do Moodle e o resumo de domingo.</p>`;
        }

        const fcmSynced = state.notifPrefs?.fcmSyncedAt
          ? (() => {
              const dt = new Date(state.notifPrefs.fcmSyncedAt);
              return isNaN(dt) ? '' : dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            })()
          : '';
        const fcmLabel = state.notifPrefs?.fcmStatus === 'active_token'
          ? `FCM ativo (${escapeHTML(state.notifPrefs.fcmTokenPreview || 'token salvo')}${fcmSynced ? ` · ${escapeHTML(fcmSynced)}` : ''})`
          : state.notifPrefs?.fcmStatus === 'prefs_synced'
            ? `Preferências FCM salvas na nuvem${fcmSynced ? ` (${escapeHTML(fcmSynced)})` : ''}`
            : 'Firebase Cloud Messaging pronto para vincular à sua conta Google';

        banner.innerHTML = `
          ${permHtml}
          <p class="text-[10px] text-muted">${fcmLabel}</p>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            ${perm !== 'granted' ? `
              <button type="button" onclick="enableDeviceNotifications()" class="px-3 py-1.5 rounded-xl font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white transition">
                Ativar Push
              </button>
            ` : ''}
            <button type="button" onclick="registerFcmAndSyncPushSettings({ interactiveAuth: true })" class="px-3 py-1.5 rounded-xl font-bold surface-card hover:border-indigo-500/50 transition">
              Sincronizar FCM
            </button>
            <button type="button" onclick="previewWeeklySundayDigest()" class="px-3 py-1.5 rounded-xl font-bold surface-card hover:border-indigo-500/50 transition">
              Ver Resumo Semanal
            </button>
            <button type="button" onclick="runSilentBackgroundCheck(true)" class="px-3 py-1.5 rounded-xl font-semibold surface-card hover:opacity-85 transition">
              Verificar Agora
            </button>
            <button type="button" onclick="sendTestNotification()" class="px-3 py-1.5 rounded-xl font-semibold surface-card hover:opacity-85 transition">
              Testar Push
            </button>
          </div>
        `;
      }

      const chkG = document.getElementById('notif-chk-grades');
      const chkM1d = document.getElementById('notif-chk-moodle-1d');
      const chkM = document.getElementById('notif-chk-moodle');
      const chkW = document.getElementById('notif-chk-weekly');
      const selWH = document.getElementById('notif-weekly-hour');
      const selI = document.getElementById('notif-interval-select');
      if (chkG) chkG.checked = state.notifPrefs?.grades !== false;
      if (chkM1d) chkM1d.checked = state.notifPrefs?.moodle1Day !== false;
      if (chkM) chkM.checked = state.notifPrefs?.moodle !== false;
      if (chkW) chkW.checked = state.notifPrefs?.weeklyDigest !== false;
      if (selWH) selWH.value = String(state.notifPrefs?.weeklyDigestHour ?? 19);
      if (selI) selI.value = String(state.notifPrefs?.intervalMin ?? 15);

      const listEl = document.getElementById('notif-history-list');
      if (!listEl) return;
      const items = state.notifications || [];
      if (!items.length) {
        listEl.innerHTML = `<div class="p-5 rounded-xl surface-subtle text-center text-[11px] text-muted">Nenhum alerta registrado ainda. Notas novas do SUAP, avisos de 1 dia do Moodle e o resumo de domingo aparecerão aqui.</div>`;
        return;
      }

      listEl.innerHTML = items.map(n => {
        const dt = new Date(n.at);
        const when = isNaN(dt) ? '' : `${dt.toLocaleDateString('pt-BR')} às ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
        const badge = n.kind === 'moodle'
          ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-500/15 text-orange-400">Moodle</span>'
          : n.kind === 'weekly'
            ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-400">Resumo Semanal</span>'
            : n.kind === 'fcm'
              ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-500/15 text-teal-400">FCM Push</span>'
              : '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400">SUAP</span>';
        return `
          <button type="button" onclick="onClickNotifItem('${escapeHTML(n.tab)}')"
            class="w-full text-left p-3 rounded-xl surface-subtle hover:border-indigo-500/50 transition space-y-1">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                ${badge}
                <span class="font-extrabold truncate">${escapeHTML(n.title)}</span>
              </div>
              <span class="text-[10px] text-muted shrink-0">${escapeHTML(when)}</span>
            </div>
            <p class="text-[11px] text-muted leading-relaxed">${escapeHTML(n.body)}</p>
          </button>
        `;
      }).join('');
    }

    /* ----- Instalação como App no Celular / PC (PWA) ----- */
    let deferredInstallPrompt = null;

    window.addEventListener('beforeinstallprompt', ev => {
      ev.preventDefault();
      deferredInstallPrompt = ev;
      const btn = document.getElementById('pwa-install-btn');
      if (btn) {
        btn.classList.remove('hidden');
        btn.classList.add('inline-flex');
      }
    });

    async function triggerPwaInstall() {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') {
          document.getElementById('pwa-install-btn')?.classList.add('hidden');
          showToast('Aplicativo instalado com sucesso!', 'success');
        }
        deferredInstallPrompt = null;
        return;
      }
      if (/(iphone|ipad|ipod)/i.test(navigator.userAgent)) {
        showToast('No iPhone: toque em Compartilhar (⬆️) no Safari e escolha "Adicionar à Tela de Início".', 'info');
      } else {
        showToast('Use o menu do navegador (⋮) → "Instalar aplicativo" ou "Adicionar à tela inicial".', 'info');
      }
    }

    window.addEventListener('appinstalled', () => {
      SafeStorage.set(KEEP_24H_PREF_KEY, '1');
      ['suap', 'ava'].forEach(which => {
        const rec = getSessionRecord(which);
        if (rec) setSessionToken(which, rec.token, { preserveExpiry: true });
      });
      refreshConnectUI();
    });

    /* =========================================================================
       11. MENU DE OPÇÕES & FERRAMENTAS
       ========================================================================= */
    let activeToolPanel = 'today';
    let selectedNoteSubjectKey = 'geral';
    let editingStudentCard = false;
    let syncDiffFilter = 'all';
    let even3FilterStatus = 'all';
    let even3SearchQuery = '';
    let even3FormOpen = false;
    let even3PasteOpen = false;
    let even3EditingId = '';
    let firebaseApp = null;
    let firebaseAuth = null;
    let firebaseAuthLib = null;
    let firebaseAuthInitPromise = null;
    let firebaseFirestoreDb = null;
    let firebaseFirestoreLib = null;
    let firestoreInitPromise = null;
    let cloudSyncBusy = false;
    let studyAiSubTab = 'reader'; // 'reader' | 'books' | 'search' | 'videos'
    let studyAiMode = 'summarize'; // 'summarize' | 'vision_ocr' | 'document_ai' | 'study_qa'
    let studyAiTextDraft = '';
    let studyAiFileMeta = null; // { name, mimeType, base64, sizeKb }
    let studyAiLoading = false;
    let studyAiError = '';
    let studyAiResult = null;
    let studyBooksQuery = '';
    let studyBooksLoading = false;
    let studyBooksError = '';
    let studyBooksResults = [];
    let studySearchQuery = '';
    let studySearchScope = 'youtube'; // 'youtube' | 'academic'
    let studySearchLoading = false;
    let studySearchError = '';
    let studySearchResult = null;
    let studyVideosFilter = 'all'; // 'all' | 'unwatched' | 'watched'
    let studyVideosSubject = 'all'; // 'all' | 'geral' | subjectId
    let activeStudyVideoPlayer = null; // { id, kind: 'offline'|'youtube', title, src, badge }

    const TOOL_PANEL_META = {
      'today': {
        title: 'Modo Hoje',
        subtitle: 'Aulas do dia, entregas vencendo em até 24h e checklist rápido'
      },
      'notes': {
        title: 'Caderno & Arquivos por Matéria',
        subtitle: 'Resumos, arquivos offline (PDF, fotos, slides) e links salvos direto no app'
      },
      'card': {
        title: 'Cartão Rápido do Aluno (SUAP)',
        subtitle: 'Seus dados acadêmicos do IFMG com cópia da matrícula em 1 toque'
      },
      'analytics': {
        title: 'Gráficos de Evolução de Notas',
        subtitle: 'Média por etapa, tendência das disciplinas e progresso até a meta'
      },
      'class-alerts': {
        title: 'Alerta Antes da Aula',
        subtitle: 'Notificação automática antes de cada aula com matéria e sala/laboratório'
      },
      'sync-diff': {
        title: 'Novidades da Última Sincronização',
        subtitle: 'Comparativo automático do que mudou em notas, faltas e entregas do Moodle'
      },
      'certificates': {
        title: 'Horas Complementares (ACC) & Certificados',
        subtitle: 'Controle todas as suas horas ACC por categoria (Even3, cursos online EV.G/Bradesco, extensão, monitoria e pesquisa)'
      },
      'study-ai': {
        title: 'Central de Estudos & IA',
        subtitle: 'Guias de estudo, OCR/PDF, Flashcards ativos, Pomodoro, livros ABNT e biblioteca de vídeos'
      }
    };

    function toggleOptionsMenu(ev) {
      if (ev) ev.stopPropagation();
      const dd = document.getElementById('options-menu-dropdown');
      const btn = document.getElementById('options-menu-btn');
      if (!dd || !btn) return;
      const willOpen = dd.classList.contains('hidden');
      dd.classList.toggle('hidden', !willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) updateOptionsMenuMeta();
    }

    function closeOptionsMenu() {
      const dd = document.getElementById('options-menu-dropdown');
      const btn = document.getElementById('options-menu-btn');
      if (dd) dd.classList.add('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function updateOptionsMenuMeta() {
      const digest = buildTodayDigest(state, new Date());
      const todayEl = document.getElementById('opt-meta-today');
      if (todayEl) {
        const parts = [];
        if (digest.todayClasses.length) parts.push(`${digest.todayClasses.length} aula${digest.todayClasses.length > 1 ? 's' : ''}`);
        if (digest.dueSoonTasks.length) parts.push(`${digest.dueSoonTasks.length} prazo${digest.dueSoonTasks.length > 1 ? 's' : ''}`);
        todayEl.textContent = parts.join(' · ');
      }

      const notesEl = document.getElementById('opt-meta-notes');
      if (notesEl) {
        const entries = Object.values(state.subjectNotes || {});
        const totalLinks = entries.reduce((acc, e) => acc + ((e && e.links) ? e.links.length : 0), 0);
        const totalNotes = entries.filter(e => e && e.text && e.text.trim()).length;
        const totalFiles = Array.isArray(studyFilesMetaCache) ? studyFilesMetaCache.length : 0;
        const totalItems = totalNotes + totalLinks + totalFiles;
        notesEl.textContent = totalItems ? `${totalItems}` : '';
      }

      const cardEl = document.getElementById('opt-meta-card');
      if (cardEl) {
        cardEl.textContent = state.studentProfile?.matricula ? state.studentProfile.matricula : '';
        cardEl.className = 'text-[10px] font-mono text-muted tabular-nums' + (state.studentProfile?.matricula ? ' privacy-blur' : '');
      }

      const analyticsEl = document.getElementById('opt-meta-analytics');
      if (analyticsEl) {
        if (state.subjects.length) {
          const stats = computeGradeEvolutionAnalytics(state.subjects, state.config);
          analyticsEl.textContent = formatNumBR(stats.overallAvg);
          analyticsEl.className = 'text-[10px] font-mono text-muted tabular-nums privacy-blur';
        } else {
          analyticsEl.textContent = '';
          analyticsEl.className = 'text-[10px] font-mono text-muted tabular-nums';
        }
      }

      const alertsEl = document.getElementById('opt-meta-alerts');
      if (alertsEl) {
        alertsEl.textContent = state.classAlertPrefs?.enabled
          ? `${state.classAlertPrefs.leadMinutes || 10} min`
          : '';
      }

      const syncDiffEl = document.getElementById('opt-meta-sync-diff');
      if (syncDiffEl) {
        const list = Array.isArray(state.syncChangelog) ? state.syncChangelog : [];
        const unseenCount = list.filter(b => !b.seen).reduce((acc, b) => acc + (b.entries?.length || 0), 0);
        if (unseenCount > 0) {
          syncDiffEl.textContent = `${unseenCount} nova${unseenCount === 1 ? '' : 's'}`;
          syncDiffEl.className = 'text-[10px] font-mono font-bold text-cyan-500 tabular-nums';
        } else {
          syncDiffEl.textContent = '';
          syncDiffEl.className = 'text-[10px] font-mono text-muted tabular-nums';
        }
      }

      const certsEl = document.getElementById('opt-meta-certificates');
      if (certsEl) {
        const certs = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
        if (certs.length > 0) {
          const sum = computeEven3Summary(certs, state.even3HoursGoal);
          certsEl.textContent = `${formatEven3Hours(sum.totalHours)}`;
        } else {
          certsEl.textContent = '';
        }
      }

      const glassEl = document.getElementById('opt-meta-glass');
      if (glassEl) {
        glassEl.textContent = state.glassEffect ? 'Ativo' : '';
        glassEl.className = 'text-[10px] font-mono tabular-nums shrink-0 ' + (state.glassEffect ? 'text-teal-500 font-bold' : 'text-muted');
      }

      const privEl = document.getElementById('opt-meta-privacy');
      if (privEl) {
        privEl.textContent = state.privacyMode ? 'Ativo' : '';
        privEl.className = 'text-[10px] font-mono tabular-nums ' + (state.privacyMode ? 'text-teal-500 font-bold' : 'text-muted');
      }
    }

    function openToolPanel(panelKey) {
      const valid = TOOL_PANEL_META[panelKey] ? panelKey : 'today';
      activeToolPanel = valid;
      if (valid === 'notes') {
        const validKeys = ['geral', ...state.subjects.map(s => s.id)];
        if (!validKeys.includes(selectedNoteSubjectKey)) {
          selectedNoteSubjectKey = state.subjects.length ? state.subjects[0].id : 'geral';
        }
        const curEntry = (state.subjectNotes || {})[selectedNoteSubjectKey];
        const curHasContent = Boolean(curEntry && (curEntry.text || (curEntry.links && curEntry.links.length)));
        if (selectedNoteSubjectKey === 'geral' && !curHasContent) {
          const firstWithNotes = state.subjects.find(s => {
            const e = (state.subjectNotes || {})[s.id];
            return e && (e.text || (e.links && e.links.length));
          });
          if (firstWithNotes) selectedNoteSubjectKey = firstWithNotes.id;
        }
      }
      if (state.activeTab !== 'options') {
        switchTab('options');
      } else {
        updateOptionsMenuMeta();
        renderActiveToolPanel();
      }
      requestAnimationFrame(() => {
        const activeBtn = document.querySelector(`.tool-tab-btn[data-tool-tab="${activeToolPanel}"]`);
        if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
          activeBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
        }
      });
    }

    function renderActiveToolPanel() {
      const meta = TOOL_PANEL_META[activeToolPanel] || TOOL_PANEL_META.today;
      const titleEl = document.getElementById('tools-hub-title');
      const subEl = document.getElementById('tools-hub-subtitle');
      const bodyEl = document.getElementById('tools-hub-body');
      if (!bodyEl) return;
      if (titleEl) titleEl.textContent = meta.title;
      if (subEl) subEl.textContent = meta.subtitle;

      document.querySelectorAll('.tool-tab-btn').forEach(btn => {
        const active = btn.dataset.toolTab === activeToolPanel;
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        btn.className = 'tool-tab-btn px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ' +
          (active ? 'bg-teal-600 text-white shadow-sm' : 'text-muted hover:text-teal-400');
      });

      document.querySelectorAll('.tool-nav-item').forEach(btn => {
        const active = btn.dataset.toolNav === activeToolPanel;
        btn.setAttribute('aria-current', active ? 'page' : 'false');
        btn.className = 'tool-nav-item w-full text-left px-3 py-2 rounded-lg transition flex items-center justify-between gap-2 ' +
          (active ? 'bg-teal-500/10 text-teal-600 dark:text-teal-400 font-semibold' : 'text-muted hover:text-[var(--text-main)] hover:bg-slate-500/10');
      });

      if (activeToolPanel === 'today') {
        bodyEl.innerHTML = renderToolTodayHTML();
        attachSwipeToComplete(bodyEl);
      }
      else if (activeToolPanel === 'notes') bodyEl.innerHTML = renderToolNotesHTML();
      else if (activeToolPanel === 'card') bodyEl.innerHTML = renderToolCardHTML();
      else if (activeToolPanel === 'analytics') bodyEl.innerHTML = renderToolAnalyticsHTML();
      else if (activeToolPanel === 'class-alerts') bodyEl.innerHTML = renderToolClassAlertsHTML();
      else if (activeToolPanel === 'sync-diff') bodyEl.innerHTML = renderToolSyncDiffHTML();
      else if (activeToolPanel === 'certificates') bodyEl.innerHTML = renderToolCertificatesHTML();
      else if (activeToolPanel === 'study-ai') bodyEl.innerHTML = renderToolStudyAiHTML();
      syncWakeLockUI();
    }

    /* ----- FERRAMENTA 1: MODO HOJE ----- */
    function renderToolTodayHTML() {
      const now = new Date();
      const digest = buildTodayDigest(state, now);
      const dayLabel = now.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
      const dayLabelCap = dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1);
      const hasDoneChecklist = digest.doneChecklistCount > 0;

      const classesHtml = digest.todayClasses.length
        ? digest.todayClasses.map(sl => {
            const markedToday = sl.lastAbsenceMarkedISO === digest.todayISO;
            const periods = markedToday ? (sl.lastAbsencePeriods || computeSlotClassPeriods(sl)) : computeSlotClassPeriods(sl);
            const phaseLabel = sl.phase === 'ongoing'
              ? '<span class="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">Em andamento</span>'
              : (sl.phase === 'done'
                ? '<span class="text-[11px] font-semibold text-muted">Encerrada</span>'
                : '<span class="text-[11px] font-bold text-teal-600 dark:text-teal-400">Prevista</span>');
            return `
              <div class="py-2.5 flex items-start justify-between gap-3 ${sl.phase === 'done' && !markedToday ? 'opacity-60' : ''}">
                <div class="min-w-0">
                  <p class="text-xs font-extrabold truncate">${escapeHTML(sl.subject)}</p>
                  <p class="text-[11px] text-muted mt-0.5 font-mono tabular-nums">
                    ${escapeHTML(sl.start)}–${escapeHTML(sl.end)} · ${escapeHTML(sl.shift)}${sl.room ? ` · ${escapeHTML(sl.room)}` : ''}${sl.teacher ? ` · ${escapeHTML(sl.teacher)}` : ''}
                  </p>
                </div>
                <div class="shrink-0 flex flex-col items-end gap-1">
                  ${phaseLabel}
                  <button type="button" onclick="markAbsenceFromClassSlot('${escapeHTML(sl.id)}')"
                    class="px-2 py-0.5 rounded-lg text-[10px] font-bold transition tabular-nums ${markedToday ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30' : 'surface-card text-muted hover:text-rose-500'}">
                    ${markedToday ? `Faltei (+${periods}) ↺` : `Faltei (+${periods})`}
                  </button>
                </div>
              </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-4">Nenhuma aula programada para hoje na sua grade. <button type="button" onclick="switchTab('schedule')" class="font-bold text-teal-500 hover:underline">Abrir Horários</button></p>`;

      const dueHtml = digest.dueSoonTasks.length
        ? digest.dueSoonTasks.map(t => {
            const diff = daysUntil(t.dueDate);
            const dueTone = diff < 0 ? 'text-rose-600 dark:text-rose-400' : (diff === 0 ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400');
            const srcLabel = t.source === 'moodle' ? 'Moodle' : (t.category || 'Prazo');
            return `
              <div class="swipe-task-row py-2.5 flex items-center justify-between gap-3" data-swipe-task-id="${escapeHTML(t.id)}">
                <div class="min-w-0">
                  <p class="text-xs font-extrabold truncate">${escapeHTML(t.title)}</p>
                  <p class="text-[11px] text-muted mt-0.5">
                    <span>${escapeHTML(srcLabel)}</span> · <span class="font-bold ${dueTone}">${escapeHTML(formatDueLabel(t.dueDate))}</span>
                  </p>
                </div>
                <button type="button" onclick="completeTodayTask('${escapeHTML(t.id)}')"
                  class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-subtle hover:border-emerald-500/50 hover:text-emerald-500 transition shrink-0 whitespace-nowrap">
                  Concluir
                </button>
              </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-4">Nenhuma entrega vencendo hoje ou amanhã. Tudo sob controle.</p>`;

      const checklistHtml = digest.checklist.length
        ? digest.checklist.map(item => `
            <div class="py-2 flex items-center justify-between gap-2.5">
              <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleDailyChecklistItem('${escapeHTML(item.id)}')"
                  class="w-4 h-4 accent-teal-600 rounded shrink-0" />
                <span class="text-xs font-semibold truncate ${item.done ? 'line-through text-muted' : ''}">${escapeHTML(item.text)}</span>
              </label>
              <button type="button" onclick="deleteDailyChecklistItem('${escapeHTML(item.id)}')" aria-label="Remover item"
                class="px-2 py-1 rounded-lg text-[11px] text-muted hover:text-rose-500 transition shrink-0">✕</button>
            </div>`).join('')
        : `<p class="text-xs text-muted py-3">Adicione metas rápidas para hoje (ex.: estudar capítulo 4, imprimir trabalho, revisar lista).</p>`;

      return `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style="border-color: var(--border-subtle);">
          <div>
            <p class="text-sm font-extrabold">${escapeHTML(dayLabelCap)}</p>
            <p class="text-xs text-muted font-mono tabular-nums mt-0.5">
              ${digest.todayClasses.length} aula${digest.todayClasses.length === 1 ? '' : 's'} · ${digest.dueSoonTasks.length} entrega${digest.dueSoonTasks.length === 1 ? '' : 's'} até amanhã · ${digest.doneChecklistCount}/${digest.totalChecklistCount} no checklist
            </p>
          </div>
          <button type="button" onclick="switchTab('schedule')"
            class="px-3 py-1.5 rounded-xl text-xs font-bold surface-subtle hover:border-teal-500/50 transition whitespace-nowrap">
            Ver Grade Completa →
          </button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="p-4 rounded-2xl surface-subtle space-y-2">
            <div class="flex items-center justify-between gap-2 pb-1.5 border-b" style="border-color: var(--border-subtle);">
              <h4 class="text-xs font-extrabold">Aulas de Hoje</h4>
              <span class="text-[11px] font-mono text-muted tabular-nums">${digest.todayClasses.length}</span>
            </div>
            <div class="divide-y" style="border-color: var(--border-subtle);">${classesHtml}</div>
          </div>

          <div class="p-4 rounded-2xl surface-subtle space-y-2">
            <div class="flex items-center justify-between gap-2 pb-1.5 border-b" style="border-color: var(--border-subtle);">
              <h4 class="text-xs font-extrabold">Entregas nas Próximas 24h</h4>
              <span class="text-[11px] font-mono text-muted tabular-nums">${digest.dueSoonTasks.length}</span>
            </div>
            <div class="divide-y" style="border-color: var(--border-subtle);">${dueHtml}</div>
          </div>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs font-extrabold">Checklist Rápido do Dia</h4>
            <div class="flex items-center gap-3">
              <button type="button" onclick="toggleTodayBulkPaste()" class="text-[11px] font-semibold text-teal-500 hover:underline">${todayBulkPasteOpen ? 'Fechar' : 'Colar lista'}</button>
              ${hasDoneChecklist ? `<button type="button" onclick="clearDoneDailyChecklist()" class="text-[11px] font-bold text-muted hover:text-rose-500 transition">Limpar concluídos</button>` : ''}
            </div>
          </div>
          ${todayBulkPasteOpen ? `
            <form onsubmit="submitTodayBulkChecklist(event)" class="space-y-2 pb-2 border-b" style="border-color: var(--border-subtle);">
              <textarea id="today-bulk-textarea" rows="3" placeholder="Cole vários itens (um por linha, com ou sem marcadores - • 1.)..."
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500 resize-y"></textarea>
              <div class="flex justify-end gap-2">
                <button type="button" onclick="toggleTodayBulkPaste()" class="px-3 py-1.5 rounded-lg text-[11px] text-muted">Cancelar</button>
                <button type="submit" class="px-3.5 py-1.5 rounded-lg text-[11px] font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">Criar checklist</button>
              </div>
            </form>` : ''}
          <form onsubmit="addDailyChecklistItem(event)" class="flex items-center gap-2">
            <input id="today-checklist-input" type="text" maxlength="140" placeholder="Nova tarefa rápida de hoje..."
              class="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            <button type="submit" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap shrink-0">Adicionar</button>
          </form>
          <div class="divide-y" style="border-color: var(--border-subtle);">${checklistHtml}</div>
        </div>`;
    }

    let todayBulkPasteOpen = false;

    function toggleTodayBulkPaste() {
      todayBulkPasteOpen = !todayBulkPasteOpen;
      renderActiveToolPanel();
      if (todayBulkPasteOpen) {
        setTimeout(() => document.getElementById('today-bulk-textarea')?.focus(), 20);
      }
    }

    function submitTodayBulkChecklist(ev) {
      ev.preventDefault();
      const raw = document.getElementById('today-bulk-textarea')?.value || '';
      const items = parseChecklistBulkText(raw);
      if (!items.length) {
        showToast('Cole ao menos uma linha para criar o checklist.', 'warn');
        return;
      }
      const todayISO = toLocalISO(new Date());
      state.dailyChecklist = state.dailyChecklist || [];
      items.reverse().forEach(text => {
        state.dailyChecklist.unshift({ id: safeId(), text, done: false, dateISO: todayISO });
      });
      todayBulkPasteOpen = false;
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      showToast(`${items.length} item(ns) adicionados ao checklist!`, 'success');
    }

    function addDailyChecklistItem(ev) {
      ev.preventDefault();
      const inp = document.getElementById('today-checklist-input');
      const text = String(inp?.value || '').trim();
      if (!text) return;
      state.dailyChecklist = state.dailyChecklist || [];
      state.dailyChecklist.unshift({ id: safeId(), text: text.slice(0, 140), done: false, dateISO: toLocalISO(new Date()) });
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      setTimeout(() => document.getElementById('today-checklist-input')?.focus(), 20);
    }

    function toggleDailyChecklistItem(id) {
      const item = (state.dailyChecklist || []).find(i => i.id === id);
      if (!item) return;
      item.done = !item.done;
      item.dateISO = toLocalISO(new Date());
      saveState();
      if (state.activeTab === 'overview') renderOverviewTodayPanel();
      updateOptionsMenuMeta();
      if (state.activeTab === 'options') renderActiveToolPanel();
    }

    function deleteDailyChecklistItem(id) {
      state.dailyChecklist = (state.dailyChecklist || []).filter(i => i.id !== id);
      saveState();
      if (state.activeTab === 'overview') renderOverviewTodayPanel();
      updateOptionsMenuMeta();
      if (state.activeTab === 'options') renderActiveToolPanel();
    }

    function clearDoneDailyChecklist() {
      state.dailyChecklist = (state.dailyChecklist || []).filter(i => !i.done);
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
    }

    function completeTodayTask(taskId) {
      completeTaskWithUndo(taskId);
    }

    /* ----- ARQUIVOS OFFLINE NO APP (INDEXEDDB) ----- */
    const STUDY_FILES_DB_NAME = 'radar_estudante_files_v1';
    const STUDY_FILES_STORE = 'study_files';
    const STUDY_FILE_MAX_BYTES = 20 * 1024 * 1024; // 20 MB por arquivo
    let studyFilesMetaCache = [];
    let studyFilesLoaded = false;

    function openStudyFilesDb() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('Armazenamento offline de arquivos indisponível neste navegador.'));
          return;
        }
        const req = indexedDB.open(STUDY_FILES_DB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STUDY_FILES_STORE)) {
            const store = db.createObjectStore(STUDY_FILES_STORE, { keyPath: 'id' });
            store.createIndex('subjectKey', 'subjectKey', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Erro ao abrir banco local de arquivos.'));
      });
    }

    function formatStudyFileSize(bytes) {
      const n = Number(bytes) || 0;
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
      return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    }

    function getStudyFileBadge(name, mime) {
      const ext = String(name || '').split('.').pop().toLowerCase();
      if (ext === 'pdf' || String(mime || '').includes('pdf')) return 'PDF';
      if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) || String(mime || '').startsWith('image/')) return 'IMG';
      if (['ppt', 'pptx'].includes(ext)) return 'PPT';
      if (['doc', 'docx'].includes(ext)) return 'DOC';
      if (['xls', 'xlsx', 'csv'].includes(ext)) return 'TAB';
      if (['txt', 'md'].includes(ext)) return 'TXT';
      if (['zip', 'rar', '7z'].includes(ext)) return 'ZIP';
      return (ext && ext.length <= 4) ? ext.toUpperCase() : 'ARQ';
    }

    async function loadStudyFilesIndex() {
      try {
        const db = await openStudyFilesDb();
        const items = await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_FILES_STORE, 'readonly');
          const req = tx.objectStore(STUDY_FILES_STORE).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error);
        });
        db.close();
        studyFilesMetaCache = items.map(it => ({
          id: it.id,
          subjectKey: it.subjectKey || 'geral',
          name: it.name || 'Arquivo',
          mimeType: it.mimeType || 'application/octet-stream',
          size: Number(it.size) || 0,
          createdAt: it.createdAt || '',
        })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        studyFilesLoaded = true;
        updateOptionsMenuMeta();
        if (state.activeTab === 'options' && activeToolPanel === 'notes') {
          renderActiveToolPanel();
        }
      } catch (e) {
        studyFilesLoaded = true;
      }
    }

    async function addStudyFilesFromInput(inputEl) {
      const files = Array.from((inputEl && inputEl.files) || []);
      if (!files.length) return;
      let savedCount = 0;
      let skippedLarge = 0;
      try {
        const db = await openStudyFilesDb();
        for (const file of files) {
          if (file.size > STUDY_FILE_MAX_BYTES) {
            skippedLarge++;
            continue;
          }
          const rec = {
            id: safeId(`file_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
            subjectKey: selectedNoteSubjectKey || 'geral',
            name: String(file.name || 'material').slice(0, 140),
            mimeType: file.type || 'application/octet-stream',
            size: file.size || 0,
            createdAt: new Date().toISOString(),
            blob: file,
          };
          await new Promise((resolve, reject) => {
            const tx = db.transaction(STUDY_FILES_STORE, 'readwrite');
            tx.objectStore(STUDY_FILES_STORE).put(rec);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
          savedCount++;
        }
        db.close();
      } catch (err) {
        console.error('Erro ao salvar arquivo offline:', err);
        showToast('Não foi possível salvar o arquivo neste navegador.', 'error');
      }
      if (inputEl) inputEl.value = '';
      await loadStudyFilesIndex();
      if (savedCount > 0) {
        showToast(
          `${savedCount} arquivo${savedCount > 1 ? 's' : ''} salvo${savedCount > 1 ? 's' : ''} no app (disponível offline).`,
          'success'
        );
      }
      if (skippedLarge > 0) {
        showToast(`${skippedLarge} arquivo${skippedLarge > 1 ? 's' : ''} passou do limite de 20 MB.`, 'warn');
      }
    }

    async function getStudyFileRecordById(fileId) {
      const db = await openStudyFilesDb();
      const rec = await new Promise((resolve, reject) => {
        const tx = db.transaction(STUDY_FILES_STORE, 'readonly');
        const req = tx.objectStore(STUDY_FILES_STORE).get(fileId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return rec;
    }

    async function openSavedStudyFile(fileId, forceDownload) {
      try {
        const rec = await getStudyFileRecordById(fileId);
        if (!rec || !rec.blob) {
          showToast('Arquivo não encontrado no armazenamento local.', 'error');
          return;
        }
        const blobUrl = URL.createObjectURL(rec.blob);
        const SAFE_PREVIEW_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'text/plain']);
        const normalizedMime = String(rec.mimeType || '').split(';')[0].trim().toLowerCase();
        const unsafePreviewExt = /\.(x?html?|svg|xml|m?js)$/i.test(String(rec.name || '').trim());
        const canPreview = !forceDownload && !unsafePreviewExt && SAFE_PREVIEW_MIMES.has(normalizedMime);
        if (canPreview) {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
        } else {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = rec.name || 'material';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60 * 1000);
      } catch (err) {
        showToast('Não foi possível abrir o arquivo salvo.', 'error');
      }
    }

    async function removeSavedStudyFile(fileId) {
      try {
        const db = await openStudyFilesDb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_FILES_STORE, 'readwrite');
          tx.objectStore(STUDY_FILES_STORE).delete(fileId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        await loadStudyFilesIndex();
        showToast('Arquivo removido do app.', 'info');
      } catch (err) {
        showToast('Erro ao remover arquivo.', 'error');
      }
    }

    async function clearAllStudyFilesVault() {
      studyFilesMetaCache = [];
      try {
        const db = await openStudyFilesDb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_FILES_STORE, 'readwrite');
          tx.objectStore(STUDY_FILES_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      } catch (e) {}
    }

    /* ----- FERRAMENTA 2: CADERNO & ARQUIVOS POR MATÉRIA ----- */
    function renderToolNotesHTML() {
      if (!studyFilesLoaded) {
        loadStudyFilesIndex();
      }
      const options = [{ key: 'geral', label: 'Anotações Gerais' }].concat(
        state.subjects.map(s => ({ key: s.id, label: s.name }))
      );
      if (!options.some(o => o.key === selectedNoteSubjectKey)) {
        selectedNoteSubjectKey = 'geral';
      }
      const entry = (state.subjectNotes && state.subjectNotes[selectedNoteSubjectKey]) || { text: '', links: [], updatedAt: '' };
      const subjectFiles = studyFilesMetaCache.filter(f => (f.subjectKey || 'geral') === selectedNoteSubjectKey);
      const totalFilesSize = subjectFiles.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
      const updatedLabel = entry.updatedAt
        ? `Salvo em ${new Date(entry.updatedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
        : 'Salvo automaticamente neste aparelho';

      const filesHtml = subjectFiles.length
        ? subjectFiles.map(f => {
            const badge = getStudyFileBadge(f.name, f.mimeType);
            const dateStr = f.createdAt ? new Date(f.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
            return `
              <div class="py-2.5 flex items-center justify-between gap-2.5">
                <button type="button" onclick="openSavedStudyFile('${escapeHTML(f.id)}', false)"
                  class="min-w-0 flex-1 text-left flex items-center gap-2.5 group">
                  <span class="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold surface-card text-teal-400 shrink-0">${escapeHTML(badge)}</span>
                  <span class="min-w-0">
                    <span class="block text-xs font-bold group-hover:text-teal-400 transition truncate">${escapeHTML(f.name)}</span>
                    <span class="block text-[10px] font-mono text-muted tabular-nums">${escapeHTML(formatStudyFileSize(f.size))}${dateStr ? ` · ${escapeHTML(dateStr)}` : ''}</span>
                  </span>
                </button>
                <div class="flex items-center gap-1.5 shrink-0 text-[11px]">
                  <button type="button" onclick="openSavedStudyFile('${escapeHTML(f.id)}', false)"
                    class="px-2 py-1 rounded-lg font-semibold text-teal-500 hover:underline">Abrir</button>
                  <button type="button" onclick="openSavedStudyFile('${escapeHTML(f.id)}', true)"
                    class="px-2 py-1 rounded-lg text-muted hover:text-teal-400 transition">Baixar</button>
                  <button type="button" onclick="removeSavedStudyFile('${escapeHTML(f.id)}')" aria-label="Remover arquivo"
                    class="px-1.5 py-1 rounded-lg text-muted hover:text-rose-500 transition">✕</button>
                </div>
              </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-2">Nenhum arquivo salvo aqui ainda — PDFs, fotos do quadro, slides ou listas ficam guardados offline direto no app (até 20 MB por arquivo).</p>`;

      const linksHtml = entry.links.length
        ? entry.links.map(lk => {
            const meta = classifyNoteLink(lk.url);
            return `
            <div class="py-2 flex items-center justify-between gap-2.5">
              <a href="${escapeHTML(lk.url)}" target="_blank" rel="noopener noreferrer"
                class="min-w-0 flex-1 flex items-center gap-2 text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
                <span class="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold surface-card text-muted shrink-0">${escapeHTML(meta.badge)}</span>
                <span class="truncate">${escapeHTML(lk.title)} <span class="text-[10px] text-muted font-normal">↗</span></span>
              </a>
              <button type="button" onclick="removeSubjectNoteLink('${escapeHTML(lk.id)}')" aria-label="Remover link"
                class="px-2 py-1 rounded-lg text-[11px] text-muted hover:text-rose-500 transition shrink-0">Remover</button>
            </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-2">Nenhum link salvo aqui ainda. Abra o <strong>Google Drive ↗</strong> acima, copie o link da pasta/arquivo e cole aqui.</p>`;

      return `
        <input id="tool-study-file-input" type="file" multiple onchange="addStudyFilesFromInput(this)" class="hidden" />

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex-1 min-w-0">
            <label for="tool-note-subject" class="block text-[11px] font-bold text-muted mb-1">Caderno da Disciplina</label>
            <select id="tool-note-subject" onchange="selectNoteSubject(this.value)"
              class="w-full sm:max-w-sm px-3 py-2 rounded-xl text-xs font-bold surface-subtle outline-none focus:ring-2 focus:ring-teal-500">
              ${options.map(o => {
                const n = state.subjectNotes && state.subjectNotes[o.key];
                const hasFile = studyFilesMetaCache.some(f => (f.subjectKey || 'geral') === o.key);
                const hasData = hasFile || (n && ((n.text && n.text.trim()) || (n.links && n.links.length)));
                return `<option value="${escapeHTML(o.key)}" ${o.key === selectedNoteSubjectKey ? 'selected' : ''}>${escapeHTML(o.label)}${hasData ? ' •' : ''}</option>`;
              }).join('')}
            </select>
          </div>
          <p id="tool-note-saved-status" class="text-[11px] text-muted sm:self-end">${escapeHTML(updatedLabel)}</p>
        </div>

        <div class="space-y-1.5">
          <label for="tool-note-textarea" class="block text-xs font-extrabold">Anotações, Resumos e Recados</label>
          <textarea id="tool-note-textarea" rows="6" oninput="saveCurrentSubjectNoteText(this.value)"
            placeholder="Escreva aqui resumos de prova, datas combinadas em sala, livros indicados ou observações do professor..."
            class="w-full p-3.5 rounded-2xl text-xs leading-relaxed surface-subtle outline-none focus:ring-2 focus:ring-teal-500 resize-y">${escapeHTML(entry.text || '')}</textarea>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-xs font-extrabold">Arquivos Salvos no App (Offline)</h4>
              <p class="text-[11px] text-muted font-mono tabular-nums">${subjectFiles.length} arquivo${subjectFiles.length === 1 ? '' : 's'}${totalFilesSize ? ` · ${formatStudyFileSize(totalFilesSize)}` : ''}</p>
            </div>
            <label for="tool-study-file-input"
              class="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
              + Salvar arquivo
            </label>
          </div>
          <div class="divide-y" style="border-color: var(--border-subtle);">${filesHtml}</div>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h4 class="text-xs font-extrabold">Links Rápidos</h4>
              <span class="text-[11px] font-mono text-muted tabular-nums">${entry.links.length} salvo${entry.links.length === 1 ? '' : 's'}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-muted">
              <a href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer"
                class="text-teal-500 hover:underline whitespace-nowrap">Google Drive ↗</a>
              <span class="opacity-40" aria-hidden="true">·</span>
              <a href="https://docs.google.com/document/create" target="_blank" rel="noopener noreferrer"
                class="hover:text-teal-400 transition whitespace-nowrap">Novo Doc ↗</a>
              <span class="opacity-40" aria-hidden="true">·</span>
              <a href="https://docs.google.com/presentation/create" target="_blank" rel="noopener noreferrer"
                class="hover:text-teal-400 transition whitespace-nowrap">Novo Slide ↗</a>
            </div>
          </div>
          <form onsubmit="addSubjectNoteLink(event)" class="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input id="tool-link-title" type="text" maxlength="80" placeholder="Título (ex.: Pasta Drive, Slides)"
              class="sm:col-span-4 px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            <input id="tool-link-url" type="text" required placeholder="https://drive.google.com/..."
              class="sm:col-span-6 px-3 py-2 rounded-xl text-xs font-mono surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            <button type="submit" class="sm:col-span-2 px-3 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">Salvar</button>
          </form>
          <div class="divide-y" style="border-color: var(--border-subtle);">${linksHtml}</div>

          <div class="pt-3 border-t space-y-2" style="border-color: var(--border-subtle);">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[11px] font-semibold text-muted">Atalhos de ferramentas</p>
              <button type="button" onclick="toggleEditStudyTools()" class="text-[11px] font-medium text-teal-500 hover:underline">
                ${editingStudyTools ? 'Concluir' : 'Personalizar'}
              </button>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              ${(state.studyTools || []).map(tl => `
                <span class="inline-flex items-center gap-1">
                  <a href="${escapeHTML(tl.url)}" target="_blank" rel="noopener noreferrer" class="font-medium hover:text-teal-500 transition">${escapeHTML(tl.name)} <span class="text-[10px] text-muted">↗</span></a>
                  ${editingStudyTools ? `<button type="button" onclick="removeStudyTool('${escapeHTML(tl.id)}')" aria-label="Remover ferramenta" class="text-[10px] text-rose-500 hover:underline">✕</button>` : ''}
                </span>`).join('<span class="text-muted opacity-35" aria-hidden="true">·</span>')}
            </div>
            ${editingStudyTools ? `
              <form onsubmit="addStudyToolFromForm(event)" class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input id="study-tool-name" type="text" required maxlength="36" placeholder="Nome (ex.: Desmos)"
                  class="sm:col-span-4 px-2.5 py-1.5 rounded-lg text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
                <input id="study-tool-url" type="url" required placeholder="https://..."
                  class="sm:col-span-6 px-2.5 py-1.5 rounded-lg text-xs font-mono surface-card outline-none focus:ring-2 focus:ring-teal-500" />
                <button type="submit" class="sm:col-span-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition">Adicionar</button>
              </form>` : ''}
          </div>
        </div>`;
    }

    let editingStudyTools = false;

    function toggleEditStudyTools() {
      editingStudyTools = !editingStudyTools;
      renderActiveToolPanel();
    }

    function addStudyToolFromForm(ev) {
      ev.preventDefault();
      const name = document.getElementById('study-tool-name')?.value.trim() || '';
      const rawUrl = document.getElementById('study-tool-url')?.value.trim() || '';
      const url = normalizeSafeExternalUrl(rawUrl);
      if (!name || !url) {
        showToast('Informe nome e link válido começando com https://', 'warn');
        return;
      }
      state.studyTools = normalizeStudyTools([...(state.studyTools || []), { id: 'st_' + uid(), name, url }]);
      saveState();
      renderActiveToolPanel();
      showToast(`Atalho "${name}" adicionado!`, 'success');
    }

    function removeStudyTool(id) {
      state.studyTools = (state.studyTools || []).filter(t => t.id !== id);
      saveState();
      renderActiveToolPanel();
    }

    function classifyNoteLink(url) {
      const u = String(url || '').toLowerCase();
      if (u.includes('drive.google.com/drive/folders')) return { badge: 'DRIVE', defaultTitle: 'Pasta no Google Drive' };
      if (u.includes('drive.google.com')) return { badge: 'DRIVE', defaultTitle: 'Arquivo no Google Drive' };
      if (u.includes('docs.google.com/document')) return { badge: 'DOCS', defaultTitle: 'Documento Google Docs' };
      if (u.includes('docs.google.com/presentation')) return { badge: 'SLIDES', defaultTitle: 'Google Slides' };
      if (u.includes('docs.google.com/spreadsheets')) return { badge: 'PLAN', defaultTitle: 'Google Planilhas' };
      if (u.includes('youtube.com') || u.includes('youtu.be')) return { badge: 'VÍDEO', defaultTitle: 'Videoaula YouTube' };
      if (u.includes('github.com')) return { badge: 'GIT', defaultTitle: 'Repositório GitHub' };
      return { badge: 'LINK', defaultTitle: '' };
    }

    function selectNoteSubject(key) {
      selectedNoteSubjectKey = key || 'geral';
      renderActiveToolPanel();
    }

    function saveCurrentSubjectNoteText(textVal) {
      state.subjectNotes = state.subjectNotes || {};
      const cur = state.subjectNotes[selectedNoteSubjectKey] || { text: '', links: [], updatedAt: '' };
      cur.text = String(textVal || '').slice(0, 12000);
      cur.updatedAt = new Date().toISOString();
      if (!cur.text.trim() && !cur.links.length) {
        delete state.subjectNotes[selectedNoteSubjectKey];
      } else {
        state.subjectNotes[selectedNoteSubjectKey] = cur;
      }
      saveState();
      updateOptionsMenuMeta();
      const statusEl = document.getElementById('tool-note-saved-status');
      if (statusEl) statusEl.textContent = 'Salvo agora neste navegador';
    }

    function addSubjectNoteLink(ev) {
      ev.preventDefault();
      const titleInp = document.getElementById('tool-link-title');
      const urlInp = document.getElementById('tool-link-url');
      const safeUrl = normalizeSafeExternalUrl(urlInp?.value || '');
      if (!safeUrl) {
        showToast('Informe um link válido começando com https:// ou domínio completo.', 'warn');
        return;
      }
      const meta = classifyNoteLink(safeUrl);
      const title = String(titleInp?.value || '').trim() || meta.defaultTitle || safeUrl.replace(/^https?:\/\//i, '').slice(0, 42);
      state.subjectNotes = state.subjectNotes || {};
      const cur = state.subjectNotes[selectedNoteSubjectKey] || { text: '', links: [], updatedAt: '' };
      cur.links.unshift({ id: safeId(), title: title.slice(0, 80), url: safeUrl });
      cur.updatedAt = new Date().toISOString();
      state.subjectNotes[selectedNoteSubjectKey] = cur;
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      showToast('Link salvo no caderno!', 'success');
    }

    function removeSubjectNoteLink(linkId) {
      const cur = state.subjectNotes && state.subjectNotes[selectedNoteSubjectKey];
      if (!cur) return;
      cur.links = (cur.links || []).filter(l => l.id !== linkId);
      cur.updatedAt = new Date().toISOString();
      if (!cur.text.trim() && !cur.links.length) delete state.subjectNotes[selectedNoteSubjectKey];
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
    }

    /* ----- FERRAMENTA 3: CARTÃO RÁPIDO DO ALUNO (SUAP) ----- */
    async function syncStudentProfileFromSuap(opts = {}) {
      const manual = Boolean(opts.manual);
      if (!getSessionToken('suap')) {
        if (manual) {
          openConnectModal('suap');
          showToast('Entre com seu login do SUAP para puxar seu cartão do aluno automaticamente.', 'info');
        }
        return false;
      }
      try {
        let raw = null;
        for (const path of ['/api/v2/minhas-informacoes/meus-dados/', '/api/v2/rh/meus-dados/']) {
          const resp = await suapApi(path).catch(() => null);
          if (resp && !resp.__notFound && typeof resp === 'object' && (resp.matricula || resp.nome || resp.nome_usual || resp.vinculo)) {
            raw = resp;
            break;
          }
        }
        if (!raw) {
          if (manual) showToast('O SUAP não retornou dados cadastrais neste endpoint. Você pode preencher manualmente.', 'info');
          return false;
        }
        const extracted = extractStudentProfileFromSuap(raw);
        // Preserva campos preenchidos manualmente caso a API omita algum
        const prev = state.studentProfile || {};
        state.studentProfile = normalizeStudentProfile({
          nome: extracted.nome || prev.nome,
          nomeUsual: extracted.nomeUsual || prev.nomeUsual,
          matricula: extracted.matricula || prev.matricula,
          curso: extracted.curso || prev.curso,
          campus: extracted.campus || prev.campus,
          turma: extracted.turma || prev.turma,
          situacao: extracted.situacao || prev.situacao,
          ira: extracted.ira || prev.ira,
          email: extracted.email || prev.email,
          updatedAt: new Date().toISOString()
        });
        if (!state.studentInfo && state.studentProfile.nomeUsual) {
          state.studentInfo = [state.studentProfile.nomeUsual, state.studentProfile.curso].filter(Boolean).join(' · ');
        }
        saveState();
        syncHeaderAndBadges();
        updateOptionsMenuMeta();
        if (state.activeTab === 'options' && activeToolPanel === 'card') {
          renderActiveToolPanel();
        }
        if (manual) showToast('Cartão do aluno atualizado pelo SUAP!', 'success');
        return true;
      } catch (e) {
        if (manual) showToast(e.message || 'Falha ao buscar dados do aluno no SUAP.', 'error');
        return false;
      }
    }

    function renderToolCardHTML() {
      const p = state.studentProfile || normalizeStudentProfile({});
      const hasAny = Boolean(p.nome || p.nomeUsual || p.matricula || p.curso);
      const displayName = p.nomeUsual || p.nome || 'Estudante IFMG';
      const hasSuap = Boolean(getSessionToken('suap'));

      const editFormHtml = editingStudentCard ? `
        <form onsubmit="saveStudentProfileManual(event)" class="p-4 rounded-2xl surface-subtle space-y-3">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-extrabold">Editar Dados do Cartão</h4>
            <button type="button" onclick="toggleStudentCardEdit(false)" class="text-[11px] font-bold text-muted hover:text-teal-400">Cancelar</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label for="card-in-nome" class="block text-[11px] font-semibold text-muted mb-1">Nome</label>
              <input id="card-in-nome" type="text" value="${escapeHTML(p.nomeUsual || p.nome)}" placeholder="Seu nome"
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label for="card-in-mat" class="block text-[11px] font-semibold text-muted mb-1">Matrícula</label>
              <input id="card-in-mat" type="text" value="${escapeHTML(p.matricula)}" placeholder="Ex.: 2026123456"
                class="w-full px-3 py-2 rounded-xl text-xs font-mono surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div class="sm:col-span-2">
              <label for="card-in-curso" class="block text-[11px] font-semibold text-muted mb-1">Curso</label>
              <input id="card-in-curso" type="text" value="${escapeHTML(p.curso)}" placeholder="Ex.: Técnico Integrado em Informática"
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label for="card-in-campus" class="block text-[11px] font-semibold text-muted mb-1">Campus</label>
              <input id="card-in-campus" type="text" value="${escapeHTML(p.campus)}" placeholder="Ex.: Campus Betim"
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label for="card-in-turma" class="block text-[11px] font-semibold text-muted mb-1">Turma</label>
              <input id="card-in-turma" type="text" value="${escapeHTML(p.turma)}" placeholder="Ex.: 2º Ano Info"
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label for="card-in-ira" class="block text-[11px] font-semibold text-muted mb-1">IRA / Coeficiente</label>
              <input id="card-in-ira" type="text" value="${escapeHTML(p.ira)}" placeholder="Ex.: 84,50"
                class="w-full px-3 py-2 rounded-xl text-xs font-mono surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label for="card-in-email" class="block text-[11px] font-semibold text-muted mb-1">E-mail Institucional</label>
              <input id="card-in-email" type="email" value="${escapeHTML(p.email)}" placeholder="aluno@ifmg.edu.br"
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
          </div>
          <div class="flex justify-end">
            <button type="submit" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition">Salvar Cartão</button>
          </div>
        </form>` : '';

      return `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs text-muted">Consulte ou copie sua matrícula rapidamente mesmo offline.</p>
          <div class="flex items-center gap-2">
            <button type="button" onclick="syncStudentProfileFromSuap({ manual: true })"
              class="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap">
              ${hasSuap ? 'Atualizar do SUAP' : 'Puxar do SUAP'}
            </button>
            <button type="button" onclick="toggleStudentCardEdit(${editingStudentCard ? 'false' : 'true'})"
              class="px-3.5 py-2 rounded-xl text-xs font-bold surface-subtle hover:border-teal-500/50 transition whitespace-nowrap">
              ${editingStudentCard ? 'Fechar Edição' : 'Editar Manual'}
            </button>
          </div>
        </div>

        <div class="rounded-2xl p-5 sm:p-6 bg-gradient-to-br from-[#0e3f44] via-[#0b2333] to-[#08121f] text-white border border-teal-400/20 shadow-lg space-y-5">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-teal-200/80">Identificação Rápida · Não Oficial</p>
              <h4 class="font-display text-lg sm:text-xl font-bold tracking-tight mt-0.5 truncate">${escapeHTML(displayName)}</h4>
              ${p.curso ? `<p class="text-xs text-slate-200/90 mt-1">${escapeHTML(p.curso)}</p>` : `<p class="text-xs text-slate-300/75 mt-1">Conecte o SUAP ou clique em Editar Manual para preencher seu cartão.</p>`}
            </div>
            <div class="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 font-display font-bold text-sm text-teal-200">
              ${escapeHTML((displayName || 'IF').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'IF')}
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-white/15">
            <div>
              <p class="text-[11px] text-teal-200/75">Matrícula</p>
              <p class="privacy-blur text-lg sm:text-2xl font-mono font-extrabold tracking-wider tabular-nums mt-0.5">${escapeHTML(p.matricula || '—')}</p>
            </div>
            <button type="button" onclick="copyStudentMatricula()" ${p.matricula ? '' : 'disabled'}
              class="px-4 py-2 rounded-xl text-xs font-extrabold ${p.matricula ? 'bg-white text-slate-900 hover:bg-teal-50' : 'bg-white/15 text-white/50 cursor-not-allowed'} transition whitespace-nowrap">
              Copiar matrícula
            </button>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p class="text-[11px] text-teal-200/70">Campus</p>
              <p class="font-bold mt-0.5 truncate">${escapeHTML(p.campus || '—')}</p>
            </div>
            <div>
              <p class="text-[11px] text-teal-200/70">Turma</p>
              <p class="font-bold mt-0.5 truncate">${escapeHTML(p.turma || '—')}</p>
            </div>
            <div>
              <p class="text-[11px] text-teal-200/70">IRA / Coeficiente</p>
              <p class="privacy-blur font-mono font-extrabold tabular-nums mt-0.5">${escapeHTML(p.ira || (state.subjects.length ? formatNumBR(computeWeightedIra(state.subjects).value) : '—'))}</p>
            </div>
            <div>
              <p class="text-[11px] text-teal-200/70">Situação</p>
              <p class="font-bold mt-0.5 truncate">${escapeHTML(p.situacao || (hasAny ? 'Matriculado' : '—'))}</p>
            </div>
          </div>
          ${p.email ? `<p class="text-[11px] text-slate-300/80 truncate">E-mail: <span class="privacy-blur font-mono">${escapeHTML(p.email)}</span></p>` : ''}
        </div>
        ${editFormHtml}`;
    }

    function toggleStudentCardEdit(open) {
      editingStudentCard = Boolean(open);
      renderActiveToolPanel();
    }

    function saveStudentProfileManual(ev) {
      ev.preventDefault();
      state.studentProfile = normalizeStudentProfile({
        nome: document.getElementById('card-in-nome')?.value || '',
        nomeUsual: document.getElementById('card-in-nome')?.value || '',
        matricula: document.getElementById('card-in-mat')?.value || '',
        curso: document.getElementById('card-in-curso')?.value || '',
        campus: document.getElementById('card-in-campus')?.value || '',
        turma: document.getElementById('card-in-turma')?.value || '',
        situacao: state.studentProfile?.situacao || 'Matriculado',
        ira: document.getElementById('card-in-ira')?.value || '',
        email: document.getElementById('card-in-email')?.value || '',
        updatedAt: new Date().toISOString()
      });
      editingStudentCard = false;
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      showToast('Cartão do aluno salvo!', 'success');
    }

    async function copyStudentMatricula() {
      const mat = String(state.studentProfile?.matricula || '').trim();
      if (!mat) {
        showToast('Nenhuma matrícula cadastrada ainda.', 'warn');
        return;
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(mat);
        } else {
          const ta = document.createElement('textarea');
          ta.value = mat;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        showToast(`Matrícula ${mat} copiada!`, 'success');
      } catch (e) {
        showToast(`Matrícula: ${mat}`, 'info');
      }
    }

    /* ----- FERRAMENTA 4: GRÁFICOS DE EVOLUÇÃO DE NOTAS (SVG PURO) ----- */
    function renderToolAnalyticsHTML() {
      if (!state.subjects.length) {
        return `
          <div class="p-8 rounded-2xl surface-subtle text-center space-y-3">
            <h4 class="text-sm font-extrabold">Nenhuma disciplina no boletim ainda</h4>
            <p class="text-xs text-muted max-w-md mx-auto">Conecte seu login do SUAP ou importe o PDF do boletim para visualizar a evolução das suas notas etapa por etapa.</p>
            <button type="button" onclick="openConnectModal('suap')"
              class="px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition">
              Conectar SUAP
            </button>
          </div>`;
      }

      const data = computeGradeEvolutionAnalytics(state.subjects, state.config);
      const iraInfo = computeWeightedIra(state.subjects);
      const stageColors = ['#14b8a6', '#0ea5e9', '#8b5cf6', '#f59e0b'];

      // SVG Line + Area Chart para Média por Etapa
      const activePts = data.stageStats.map((st, idx) => ({
        idx,
        label: st.label,
        avg: st.avg,
        count: st.count
      }));
      const maxStageVal = Math.max(35, ...activePts.map(p => p.avg || 0));
      const svgW = 560;
      const svgH = 190;
      const padL = 40;
      const padR = 24;
      const padT = 26;
      const padB = 30;
      const plotW = svgW - padL - padR;
      const plotH = svgH - padT - padB;
      const plotPadX = 32;
      const xFor = i => activePts.length > 1
        ? (padL + plotPadX) + (i / (activePts.length - 1)) * (plotW - plotPadX * 2)
        : padL + plotW / 2;
      const yFor = v => padT + plotH - (Math.min(maxStageVal, Math.max(0, v)) / maxStageVal) * plotH;

      const validCoords = activePts
        .map(p => (p.avg !== null ? { x: xFor(p.idx), y: yFor(p.avg), avg: p.avg, label: p.label } : null))
        .filter(Boolean);

      const polyPoints = validCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
      const areaPath = validCoords.length >= 2
        ? `M ${validCoords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} ` +
          validCoords.map(c => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ') +
          ` L ${validCoords[validCoords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';

      const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(f => {
        const val = Math.round(maxStageVal * f);
        const y = yFor(val);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${svgW - padR}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" />
          <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="currentColor" fill-opacity="0.55" font-size="10" font-family="JetBrains Mono, monospace">${val}</text>`;
      }).join('');

      const lineChartSvg = `
        <svg viewBox="0 0 ${svgW} ${svgH}" class="w-full h-auto block" role="img" aria-label="Gráfico de média geral por etapa">
          <defs>
            <linearGradient id="radar-evo-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#14b8a6" stop-opacity="0.32" />
              <stop offset="100%" stop-color="#14b8a6" stop-opacity="0.02" />
            </linearGradient>
          </defs>
          ${gridTicks}
          ${areaPath ? `<path d="${areaPath}" fill="url(#radar-evo-fill)" />` : ''}
          ${validCoords.length >= 2 ? `<polyline fill="none" stroke="#14b8a6" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}" />` : ''}
          ${activePts.map(p => `
            <text x="${xFor(p.idx).toFixed(1)}" y="${svgH - 8}" text-anchor="middle" fill="currentColor" fill-opacity="0.7" font-size="11" font-weight="600">${escapeHTML(p.label)}</text>
          `).join('')}
          ${validCoords.map(c => `
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.8" fill="#14b8a6" stroke="#ffffff" stroke-width="2" />
            <text x="${c.x.toFixed(1)}" y="${(c.y - 10).toFixed(1)}" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace">${formatNumBR(c.avg)}</text>
          `).join('')}
        </svg>`;

      const deltaText = data.overallDelta === null
        ? 'Aguardando 2ª etapa'
        : (data.overallDelta >= 0 ? `+${formatNumBR(data.overallDelta)} pts vs etapa anterior` : `${formatNumBR(data.overallDelta)} pts vs etapa anterior`);
      const deltaTone = data.overallDelta === null
        ? 'text-muted'
        : (data.overallDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400');

      const metaPct = Math.min(100, Math.round((data.meta / 100) * 100));

      const subjectBarsHtml = data.rows.map(r => {
        const trendHtml = r.trend === null
          ? ''
          : (r.trend > 0
            ? `<span class="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">+${formatNumBR(r.trend)}</span>`
            : (r.trend < 0
              ? `<span class="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">${formatNumBR(r.trend)}</span>`
              : `<span class="text-[11px] font-mono text-muted tabular-nums">0,0</span>`));

        const segments = r.perStage.map((val, idx) => {
          const w = Math.max(0, Math.min(100, (val / 100) * 100));
          if (w <= 0) return '';
          return `<div style="width:${w.toFixed(2)}%;background:${stageColors[idx % stageColors.length]}" title="${data.stageStats[idx]?.label}: ${formatNumBR(val)} pts" class="h-full"></div>`;
        }).join('');

        return `
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-bold truncate">${escapeHTML(r.name)}</span>
              <span class="privacy-blur flex items-center gap-2 shrink-0">
                ${trendHtml}
                <span class="font-mono font-extrabold tabular-nums ${r.approved ? 'text-emerald-600 dark:text-emerald-400' : ''}">${formatNumBR(r.total)} pts</span>
              </span>
            </div>
            <div class="privacy-blur relative w-full h-2.5 rounded-full bg-slate-500/15 overflow-hidden flex">
              ${segments}
              <div style="left:${metaPct}%" title="Meta ${data.meta} pts" class="absolute top-0 bottom-0 w-0.5 bg-amber-400/90"></div>
            </div>
          </div>`;
      }).join('');

      return `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="p-3.5 rounded-2xl surface-subtle">
            <p class="text-[11px] text-muted">${iraInfo.isWeighted ? 'IRA Ponderado (CH)' : 'Média Acumulada'}</p>
            <p class="privacy-blur text-xl font-mono font-extrabold tabular-nums mt-0.5">${formatNumBR(iraInfo.value)}</p>
            <p class="privacy-blur text-[11px] font-semibold mt-0.5 ${deltaTone}">${escapeHTML(iraInfo.isWeighted ? `Média simples: ${formatNumBR(data.overallAvg)} (${iraInfo.totalCh}h)` : deltaText)}</p>
          </div>
          <div class="p-3.5 rounded-2xl surface-subtle">
            <p class="text-[11px] text-muted">Aprovadas (≥ ${data.meta})</p>
            <p class="privacy-blur text-xl font-mono font-extrabold tabular-nums mt-0.5">${data.approvedCount}/${data.totalSubjects}</p>
            <p class="privacy-blur text-[11px] text-muted mt-0.5">${data.totalSubjects ? Math.round((data.approvedCount / data.totalSubjects) * 100) : 0}% do boletim</p>
          </div>
          <div class="p-3.5 rounded-2xl surface-subtle">
            <p class="text-[11px] text-muted">Em Alta / Queda</p>
            <p class="privacy-blur text-xl font-mono font-extrabold tabular-nums mt-0.5">
              <span class="text-emerald-600 dark:text-emerald-400">${data.improvingCount}↑</span>
              <span class="text-muted text-sm mx-1">/</span>
              <span class="text-rose-600 dark:text-rose-400">${data.decliningCount}↓</span>
            </p>
            <p class="text-[11px] text-muted mt-0.5">Entre últimas etapas</p>
          </div>
          <div class="p-3.5 rounded-2xl surface-subtle">
            <p class="text-[11px] text-muted">Maior Destaque</p>
            <p class="text-xs font-extrabold truncate mt-1">${escapeHTML(data.bestSubject ? data.bestSubject.name : '—')}</p>
            <p class="privacy-blur text-[11px] font-mono font-bold text-teal-600 dark:text-teal-400 tabular-nums mt-0.5">${data.bestSubject ? `${formatNumBR(data.bestSubject.total)} pts` : ''}</p>
          </div>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs font-extrabold">Média Geral por Etapa</h4>
            <span class="text-[11px] text-muted">Apenas etapas com notas lançadas</span>
          </div>
          <div class="privacy-blur-svg">
            ${data.activeStages.length ? lineChartSvg : `<p class="text-xs text-muted py-4">Lance ou sincronize notas para ver a curva de evolução por etapa.</p>`}
          </div>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="text-xs font-extrabold">Comparativo por Disciplina (linha dourada = meta ${data.meta} pts)</h4>
            <div class="flex items-center gap-3 text-[11px] text-muted">
              ${data.stageStats.map((st, idx) => `
                <span class="inline-flex items-center gap-1">
                  <span class="w-2.5 h-2.5 rounded-sm inline-block" style="background:${stageColors[idx % stageColors.length]}"></span>
                  <span>${escapeHTML(st.label)}</span>
                </span>`).join('')}
            </div>
          </div>
          <div class="space-y-3">${subjectBarsHtml}</div>
        </div>`;
    }

    /* ----- FERRAMENTA 5: ALERTA ANTES DA AULA ----- */
    function renderToolClassAlertsHTML() {
      const prefs = state.classAlertPrefs || { enabled: false, leadMinutes: 10, onlyWithRoom: false, alertedKeys: {} };
      const perm = getNotificationPermissionState();
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const todayJsDay = now.getDay();
      const lead = Number(prefs.leadMinutes) || 10;

      const upcomingToday = sortScheduleSlots(state.schedule || [])
        .filter(s => s.day === todayJsDay && (parseTimeToMinutes(s.start) ?? 0) > nowMins);

      const upcomingHtml = upcomingToday.length
        ? upcomingToday.map(sl => {
            const st = parseTimeToMinutes(sl.start) ?? 0;
            const alertAt = minutesToHHMM(Math.max(0, st - lead));
            return `
              <div class="py-2.5 flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-extrabold truncate">${escapeHTML(sl.subject)}</p>
                  <p class="text-[11px] text-muted font-mono tabular-nums mt-0.5">
                    Aula ${escapeHTML(sl.start)}–${escapeHTML(sl.end)}${sl.room ? ` · ${escapeHTML(sl.room)}` : ''}
                  </p>
                </div>
                <span class="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0 whitespace-nowrap">
                  Alerta às ${escapeHTML(alertAt)}
                </span>
              </div>`;
          }).join('')
        : `<p class="text-xs text-muted py-3">${(state.schedule || []).length ? 'Não há mais aulas futuras hoje. Os alertas voltam automaticamente no próximo dia letivo.' : 'Carregue sua grade horária do SUAP na aba Horários para ativar os alertas antes das aulas.'}</p>`;

      const permText = perm === 'granted'
        ? 'Notificações do aparelho ativas — você receberá o aviso na tela e no sino do app.'
        : (perm === 'denied'
          ? 'Notificações bloqueadas no navegador — os alertas ainda aparecerão dentro do Radar.'
          : 'Ative as notificações do navegador/celular para receber o aviso mesmo em outra aba.');

      return `
        <div class="p-4 rounded-2xl surface-subtle space-y-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h4 class="text-xs font-extrabold">Ativar Alerta Antes da Aula</h4>
              <p class="text-[11px] text-muted mt-0.5">Avisa com antecedência o nome da matéria e a sala/laboratório — ideal para trocas de sala entre manhã e tarde.</p>
            </div>
            <label class="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input id="tool-alert-enabled" type="checkbox" ${prefs.enabled ? 'checked' : ''} onchange="saveClassAlertPrefsFromUI()"
                class="w-4 h-4 accent-teal-600 rounded" />
              <span class="text-xs font-extrabold ${prefs.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted'}">${prefs.enabled ? 'Ativo' : 'Desativado'}</span>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t" style="border-color: var(--border-subtle);">
            <div>
              <label for="tool-alert-lead" class="block text-[11px] font-bold text-muted mb-1">Avisar com antecedência de</label>
              <select id="tool-alert-lead" onchange="saveClassAlertPrefsFromUI()"
                class="w-full px-3 py-2 rounded-xl text-xs font-bold surface-card outline-none focus:ring-2 focus:ring-teal-500">
                ${[5, 10, 15, 30].map(m => `<option value="${m}" ${lead === m ? 'selected' : ''}>${m} minutos antes</option>`).join('')}
              </select>
            </div>
            <div class="flex items-end">
              <label class="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer py-2">
                <input id="tool-alert-room-only" type="checkbox" ${prefs.onlyWithRoom ? 'checked' : ''} onchange="saveClassAlertPrefsFromUI()"
                  class="w-4 h-4 accent-teal-600 rounded" />
                <span>Somente aulas com sala/lab cadastrado</span>
              </label>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style="border-color: var(--border-subtle);">
            <p class="text-[11px] text-muted flex-1 min-w-[200px]">${escapeHTML(permText)}</p>
            <div class="flex items-center gap-2 shrink-0">
              ${perm !== 'granted' ? `
                <button type="button" onclick="enableDeviceNotifications().then(() => renderActiveToolPanel())"
                  class="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
                  Ativar no Aparelho
                </button>` : ''}
              <button type="button" onclick="sendTestClassAlert()"
                class="px-3.5 py-2 rounded-xl text-xs font-bold surface-card hover:border-teal-500/50 transition whitespace-nowrap">
                Testar Alerta de Aula
              </button>
            </div>
          </div>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-2">
          <div class="flex items-center justify-between gap-2 pb-1.5 border-b" style="border-color: var(--border-subtle);">
            <h4 class="text-xs font-extrabold">Próximos Alertas de Hoje</h4>
            <span class="text-[11px] font-mono text-muted tabular-nums">${upcomingToday.length}</span>
          </div>
          <div class="divide-y" style="border-color: var(--border-subtle);">${upcomingHtml}</div>
        </div>`;
    }

    function saveClassAlertPrefsFromUI() {
      const enabled = Boolean(document.getElementById('tool-alert-enabled')?.checked);
      const leadMinutes = Number(document.getElementById('tool-alert-lead')?.value) || 10;
      const onlyWithRoom = Boolean(document.getElementById('tool-alert-room-only')?.checked);
      state.classAlertPrefs = {
        enabled,
        leadMinutes: [5, 10, 15, 30].includes(leadMinutes) ? leadMinutes : 10,
        onlyWithRoom,
        alertedKeys: (state.classAlertPrefs && state.classAlertPrefs.alertedKeys) || {}
      };
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      if (enabled) {
        checkUpcomingClassAlerts();
        showToast(`Alerta antes da aula ativado (${state.classAlertPrefs.leadMinutes} min antes).`, 'success');
      } else {
        showToast('Alerta antes da aula desativado.', 'info');
      }
    }

    function sendTestClassAlert() {
      const sample = (state.schedule && state.schedule[0]) || { subject: 'Redes de Computadores', start: '13:30', end: '15:10', room: 'Lab Info 2' };
      const lead = state.classAlertPrefs?.leadMinutes || 10;
      pushChangeNotification({
        kind: 'suap',
        title: `Aula em ${lead} min: ${sample.subject}`,
        body: `${sample.start}–${sample.end}${sample.room ? ` · ${sample.room}` : ''}`,
        tab: 'schedule'
      });
      showToast(`Teste enviado: Aula em ${lead} min — ${sample.subject}${sample.room ? ` (${sample.room})` : ''}`, 'success');
    }

    function checkUpcomingClassAlerts(nowDate = new Date()) {
      if (!state.classAlertPrefs?.enabled || !(state.schedule || []).length) return;
      if (getHolidayForDate(state.holidays, toLocalISO(nowDate))) return;
      const due = findDueClassAlerts(state.schedule, state.classAlertPrefs, nowDate);
      if (!due.length) return;
      state.classAlertPrefs.alertedKeys = state.classAlertPrefs.alertedKeys || {};
      due.forEach(item => {
        state.classAlertPrefs.alertedKeys[item.key] = true;
        pushChangeNotification({
          kind: 'suap',
          title: item.title,
          body: item.body,
          tab: 'schedule'
        });
      });
      saveState();
    }

    /* ----- FERRAMENTA 6: NOVIDADES DA ÚLTIMA SINCRONIZAÇÃO (DIFF SUAP / MOODLE) ----- */
    function formatSyncTimestampBR(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' +
        d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }

    function renderOverviewSyncDiffBanner() {
      const box = document.getElementById('overview-sync-diff-banner');
      if (!box) return;
      const list = Array.isArray(state.syncChangelog) ? state.syncChangelog : [];
      const unseenBatches = list.filter(b => !b.seen && Array.isArray(b.entries) && b.entries.length > 0);
      if (!unseenBatches.length) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }

      const allUnseenEntries = unseenBatches.flatMap(b => b.entries);
      const summary = summarizeSyncDiffBatch({ entries: allUnseenEntries });
      const latestAt = formatSyncTimestampBR(unseenBatches[0].at);
      const previews = allUnseenEntries.slice(0, 2).map(e => {
        if (e.type === 'grade') {
          return `${e.subject} (${e.label}: ${e.deltaLabel})`;
        }
        if (e.type === 'absence') {
          return `${e.subject} (${e.deltaLabel})`;
        }
        if (e.type === 'moodle_new') {
          return `Moodle: ${e.label}`;
        }
        if (e.type === 'moodle_deadline') {
          return `Prazo alterado: ${e.label}`;
        }
        return `${e.subject}: ${e.deltaLabel}`;
      });
      const extraCount = allUnseenEntries.length - previews.length;

      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="surface-card rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-cyan-500/30">
          <div class="min-w-0 flex items-start gap-3">
            <div class="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0 mt-0.5">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
            </div>
            <div class="min-w-0">
              <p class="text-xs font-extrabold">
                Novidades da última sincronização
                <span class="font-normal text-muted ml-1.5">· ${escapeHTML(summary.summaryText)}${latestAt ? ` · ${escapeHTML(latestAt)}` : ''}</span>
              </p>
              <p class="privacy-blur text-[11px] text-muted mt-0.5 truncate">
                ${escapeHTML(previews.join(' · '))}${extraCount > 0 ? ` (+${extraCount})` : ''}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button type="button" onclick="openToolPanel('sync-diff')"
              class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
              Ver novidades
            </button>
            <button type="button" onclick="dismissOverviewSyncDiffBanner()" title="Marcar novidades como vistas" aria-label="Dispensar resumo de novidades"
              class="w-8 h-8 inline-flex items-center justify-center rounded-xl surface-subtle text-xs font-bold hover:border-teal-500/50 transition">
              ✕
            </button>
          </div>
        </div>
      `;
    }

    function dismissOverviewSyncDiffBanner() {
      markAllSyncDiffsSeen(true);
    }

    function markAllSyncDiffsSeen(silent = false) {
      if (!Array.isArray(state.syncChangelog)) return;
      let changed = false;
      state.syncChangelog.forEach(b => {
        if (!b.seen) {
          b.seen = true;
          changed = true;
        }
      });
      if (changed) {
        saveState();
        renderOverviewSyncDiffBanner();
        updateOptionsMenuMeta();
        if (state.activeTab === 'options' && activeToolPanel === 'sync-diff') {
          renderActiveToolPanel();
        }
        if (!silent) showToast('Novidades marcadas como vistas.', 'info');
      }
    }

    function clearSyncDiffHistory() {
      state.syncChangelog = [];
      saveState();
      renderOverviewSyncDiffBanner();
      updateOptionsMenuMeta();
      if (state.activeTab === 'options' && activeToolPanel === 'sync-diff') {
        renderActiveToolPanel();
      }
      showToast('Histórico de alterações limpo.', 'info');
    }

    function setSyncDiffFilter(filterKey) {
      syncDiffFilter = ['all', 'grades', 'absences', 'moodle'].includes(filterKey) ? filterKey : 'all';
      renderActiveToolPanel();
    }

    function renderToolSyncDiffHTML() {
      const list = Array.isArray(state.syncChangelog) ? state.syncChangelog : [];
      const unseenCount = list.filter(b => !b.seen).reduce((acc, b) => acc + (b.entries?.length || 0), 0);
      const lastCheck = state.lastSyncCheckedAt ? formatSyncTimestampBR(state.lastSyncCheckedAt) : '';

      if (!list.length) {
        return `
          <div class="p-8 rounded-2xl surface-subtle text-center space-y-3">
            <h4 class="text-sm font-extrabold">Nenhuma alteração registrada ainda</h4>
            <p class="text-xs text-muted max-w-md mx-auto leading-relaxed">
              Sempre que você sincronizar o SUAP ou o Moodle (ou importar um novo boletim), o Radar compara automaticamente com a versão anterior e destaca aqui notas alteradas, novas faltas e entregas novas.
            </p>
            ${lastCheck ? `<p class="text-[11px] font-mono text-muted">Última verificação: ${escapeHTML(lastCheck)}</p>` : ''}
            <div class="flex items-center justify-center gap-2 pt-1">
              <button type="button" onclick="openConnectModal('suap')"
                class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition">
                Sincronizar SUAP / AVA
              </button>
            </div>
          </div>`;
      }

      const filterBtns = [
        { k: 'all', label: 'Todas' },
        { k: 'grades', label: 'Notas' },
        { k: 'absences', label: 'Faltas' },
        { k: 'moodle', label: 'Moodle' }
      ].map(f => {
        const active = syncDiffFilter === f.k;
        return `<button type="button" onclick="setSyncDiffFilter('${f.k}')"
          class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${active ? 'bg-teal-600 text-white shadow-sm' : 'text-muted hover:text-teal-400'}">${f.label}</button>`;
      }).join('');

      const matchesFilter = e => {
        if (syncDiffFilter === 'all') return true;
        if (syncDiffFilter === 'grades') return e.type === 'grade' || e.type === 'subject_added';
        if (syncDiffFilter === 'absences') return e.type === 'absence';
        if (syncDiffFilter === 'moodle') return e.type === 'moodle_new' || e.type === 'moodle_deadline';
        return true;
      };

      const renderEntryRow = e => {
        const isSensitive = e.type === 'grade' || e.type === 'absence';
        let deltaCls = 'text-cyan-600 dark:text-cyan-400';
        if (e.type === 'grade') {
          deltaCls = (e.deltaNum !== null && e.deltaNum < 0)
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-emerald-600 dark:text-emerald-400';
        } else if (e.type === 'absence') {
          deltaCls = (e.deltaNum !== null && e.deltaNum > 0)
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-emerald-600 dark:text-emerald-400';
        } else if (e.type === 'moodle_deadline') {
          deltaCls = 'text-amber-600 dark:text-amber-400';
        }

        const transitionText = (e.prevText && e.nextText)
          ? `${e.prevText} → ${e.nextText}`
          : (e.nextText || '');

        return `
          <div class="py-2.5 flex items-center justify-between gap-3 border-t first:border-t-0" style="border-color: var(--border-subtle);">
            <div class="min-w-0 flex-1">
              <p class="text-xs font-extrabold truncate">${escapeHTML(e.subject)}</p>
              <p class="text-[11px] text-muted truncate mt-0.5">
                ${escapeHTML(e.label)}${transitionText ? ` · <span class="${isSensitive ? 'privacy-blur ' : ''}font-mono">${escapeHTML(transitionText)}</span>` : ''}${e.newlyApproved ? ' · <strong class="text-emerald-500">Aprovado!</strong>' : ''}
              </p>
            </div>
            <span class="${isSensitive ? 'privacy-blur ' : ''}text-xs font-mono font-extrabold tabular-nums shrink-0 ${deltaCls}">
              ${escapeHTML(e.deltaLabel)}
            </span>
          </div>`;
      };

      const batchesHtml = list.map((batch, idx) => {
        const filtered = (batch.entries || []).filter(matchesFilter);
        if (!filtered.length) return '';
        const sum = summarizeSyncDiffBatch({ entries: filtered });
        const when = formatSyncTimestampBR(batch.at);
        return `
          <div class="p-4 rounded-2xl surface-subtle space-y-2 ${!batch.seen ? 'ring-1 ring-cyan-500/35' : ''}">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <h4 class="text-xs font-extrabold truncate">${idx === 0 ? 'Última sincronização · ' : ''}${escapeHTML(batch.sourceLabel)}</h4>
                ${!batch.seen ? '<span class="text-[10px] font-bold text-cyan-500">Novo</span>' : ''}
              </div>
              <span class="text-[11px] font-mono text-muted tabular-nums">${escapeHTML(when)} · ${escapeHTML(sum.summaryText)}</span>
            </div>
            <div>${filtered.map(renderEntryRow).join('')}</div>
          </div>`;
      }).filter(Boolean).join('');

      return `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex items-center gap-1 p-1 rounded-xl surface-subtle" role="group" aria-label="Filtrar novidades">
            ${filterBtns}
          </div>
          <div class="flex items-center gap-2">
            ${unseenCount > 0 ? `
              <button type="button" onclick="markAllSyncDiffsSeen()"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
                Marcar como vistas
              </button>` : ''}
            <button type="button" onclick="clearSyncDiffHistory()"
              class="px-3 py-1.5 rounded-xl text-xs font-bold surface-subtle hover:border-rose-500/50 text-muted hover:text-rose-400 transition whitespace-nowrap">
              Limpar histórico
            </button>
          </div>
        </div>
        ${batchesHtml || `<div class="p-6 rounded-2xl surface-subtle text-center text-xs text-muted">Nenhuma alteração neste filtro.</div>`}
      `;
    }

    /* ----- FERRAMENTA 7: CERTIFICADOS EVEN3 (ACC / HORAS COMPLEMENTARES) ----- */
    const ACC_CATEGORIES = [
      'Evento / Even3',
      'Curso Online (EV.G / Bradesco / Outros)',
      'Extensão',
      'Ensino / Monitoria',
      'Pesquisa / Iniciação Científica',
      'Estágio / Visita Técnica'
    ];

    const EVEN3_ROLES = [
      'Participante',
      'Minicurso',
      'Oficina',
      'Palestrante',
      'Apresentação de Trabalho',
      'Organizador',
      'Monitoria',
      'Ouvinte'
    ];

    const EVEN3_STATUS_META = {
      pending: { label: 'Pendente de envio', short: 'Pendente', textCls: 'text-amber-600 dark:text-amber-400' },
      sent: { label: 'Enviado no SUAP', short: 'Enviado', textCls: 'text-sky-600 dark:text-sky-400' },
      validated: { label: 'Validado (ACC)', short: 'Validado', textCls: 'text-emerald-600 dark:text-emerald-400' }
    };

    function sanitizeExternalHttpUrl(rawUrl) {
      const s = String(rawUrl || '').trim();
      if (!s) return '';
      const withProto = /^https?:\/\//i.test(s) ? s : (/^(www\.)?even3\.com\.br\//i.test(s) ? 'https://' + s : '');
      if (!withProto) return '';
      try {
        const u = new URL(withProto);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
        return u.href.slice(0, 500);
      } catch (e) {
        return '';
      }
    }

    function normalizeEven3Email(rawEmail) {
      const s = String(rawEmail || '').trim().toLowerCase().slice(0, 160);
      if (!s) return '';
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : '';
    }

    function normalizeEven3HoursGoal(val) {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) return 60;
      return Math.min(2000, Math.max(1, Math.round(n * 10) / 10));
    }

    function normalizeEven3Certificate(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const title = String(raw.title || '').trim().slice(0, 180);
      if (!title) return null;
      const parsedHours = Number(String(raw.hours ?? 0).replace(',', '.'));
      const hours = Number.isFinite(parsedHours) && parsedHours >= 0
        ? Math.min(500, Math.round(parsedHours * 100) / 100)
        : 0;
      const status = ['pending', 'sent', 'validated'].includes(raw.status) ? raw.status : 'pending';
      const dateStr = String(raw.dateISO || '').trim();
      const dateISO = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : '';
      const roleRaw = String(raw.role || 'Participante').trim().slice(0, 48);
      const catRaw = String(raw.category || '').trim();
      const category = ACC_CATEGORIES.includes(catRaw)
        ? catRaw
        : (roleRaw === 'Monitoria' ? 'Ensino / Monitoria' : 'Evento / Even3');
      return {
        id: safeId(raw.id),
        title,
        category,
        event: String(raw.event || '').trim().slice(0, 140),
        role: roleRaw || 'Participante',
        hours,
        dateISO,
        code: String(raw.code || '').trim().slice(0, 80),
        url: sanitizeExternalHttpUrl(raw.url),
        localFileId: String(raw.localFileId || '').trim().slice(0, 64),
        status,
        sourceFile: String(raw.sourceFile || '').trim().slice(0, 120),
        addedAt: String(raw.addedAt || new Date().toISOString())
      };
    }

    function normalizeEven3Certificates(list) {
      if (!Array.isArray(list)) return [];
      const seen = new Set();
      const out = [];
      for (const item of list.slice(0, 200)) {
        const norm = normalizeEven3Certificate(item);
        if (!norm || seen.has(norm.id)) continue;
        seen.add(norm.id);
        out.push(norm);
      }
      return out;
    }

    function formatEven3Hours(hours) {
      const n = Number(hours) || 0;
      const rounded = Math.round(n * 100) / 100;
      return (Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',')) + 'h';
    }

    function computeEven3Summary(certs, goalHours) {
      const list = Array.isArray(certs) ? certs : [];
      const goal = normalizeEven3HoursGoal(goalHours);
      let totalHours = 0;
      let validatedHours = 0;
      let sentHours = 0;
      let pendingHours = 0;
      let validatedCount = 0;
      let sentCount = 0;
      let pendingCount = 0;
      const byCategory = {};
      for (const c of list) {
        const h = Number(c && c.hours) || 0;
        totalHours += h;
        const cat = (c && ACC_CATEGORIES.includes(c.category)) ? c.category : 'Evento / Even3';
        byCategory[cat] = Math.round(((byCategory[cat] || 0) + h) * 100) / 100;
        if (c && c.status === 'validated') { validatedHours += h; validatedCount++; }
        else if (c && c.status === 'sent') { sentHours += h; sentCount++; }
        else { pendingHours += h; pendingCount++; }
      }
      const round2 = v => Math.round(v * 100) / 100;
      const pct = goal > 0 ? Math.min(100, Math.round((totalHours / goal) * 100)) : 0;
      return {
        count: list.length,
        totalHours: round2(totalHours),
        validatedHours: round2(validatedHours),
        sentHours: round2(sentHours),
        pendingHours: round2(pendingHours),
        validatedCount,
        sentCount,
        pendingCount,
        byCategory,
        goalHours: goal,
        pct
      };
    }

    function parsePortugueseDateToISO(rawText) {
      const text = String(rawText || '');
      const numMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2}|19\d{2})\b/);
      if (numMatch) {
        const dd = String(Number(numMatch[1])).padStart(2, '0');
        const mm = String(Number(numMatch[2])).padStart(2, '0');
        const yyyy = numMatch[3];
        if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
          return `${yyyy}-${mm}-${dd}`;
        }
      }
      const months = {
        janeiro: '01', jan: '01',
        fevereiro: '02', fev: '02',
        marco: '03', mar: '03',
        abril: '04', abr: '04',
        maio: '05', mai: '05',
        junho: '06', jun: '06',
        julho: '07', jul: '07',
        agosto: '08', ago: '08',
        setembro: '09', set: '09',
        outubro: '10', out: '10',
        novembro: '11', nov: '11',
        dezembro: '12', dez: '12'
      };
      const clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const extMatch = clean.match(/\b(\d{1,2})\s+de\s+([a-z]{3,10})\s+de\s+(20\d{2}|19\d{2})\b/);
      if (extMatch && months[extMatch[2]]) {
        const dd = String(Number(extMatch[1])).padStart(2, '0');
        return `${extMatch[3]}-${months[extMatch[2]]}-${dd}`;
      }
      return '';
    }

    function parseEven3CertificateText(rawText, fileName) {
      const text = String(rawText || '').replace(/\r/g, '\n');
      const compact = text.replace(/\s+/g, ' ').trim();
      const cleanFileBase = String(fileName || '')
        .replace(/\.pdf$/i, '')
        .replace(/^(certificado|even3|declaracao|declaração)[\s_\-]+/i, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      // 1. Link Even3 (se presente no rodapé do PDF)
      let url = '';
      const urlMatch = compact.match(/https?:\/\/(?:www\.)?even3\.com\.br\/[^\s"'<>)]+/i)
        || compact.match(/(?:www\.)?even3\.com\.br\/(?:documentos|certificados?|validar-certificado|e)\/[^\s"'<>)]*/i);
      if (urlMatch) {
        url = sanitizeExternalHttpUrl(urlMatch[0].replace(/[.,;]+$/, ''));
      }

      // 2. Código de autenticação Even3 (ex.: 123456.7890123.4.5.67890123 ou código após rótulo)
      let code = '';
      const dotCode = compact.match(/\b\d{4,10}\.\d{5,12}\.\d{1,4}\.\d{1,4}\.\d{4,12}\b/);
      if (dotCode) {
        code = dotCode[0];
      } else {
        const labeledCode = compact.match(/(?:c[oó]digo(?:\s+de)?\s*(?:verifica[çc][aã]o|autentica[çc][aã]o|valida[çc][aã]o)?|autenticidade|valida[çc][aã]o)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9.\-]{5,40})/i);
        if (labeledCode && !/^https?$/i.test(labeledCode[1])) {
          code = labeledCode[1].replace(/[.,;]+$/, '');
        } else if (url) {
          const queryCode = url.match(/[?&]i=([A-Za-z0-9._\-]{6,48})/i);
          const urlCode = url.match(/even3\.com\.br\/(?:documentos|certificados?)\/([A-Za-z0-9._\-]{6,48})/i);
          if (queryCode) code = queryCode[1];
          else if (urlCode && !/^imprimir$/i.test(urlCode[1])) code = urlCode[1];
        }
      }

      // 3. Carga horária (horas ou minutos)
      let hours = 0;
      const hoursPatterns = [
        /(?:carga\s+hor[aá]ria(?:\s+total)?(?:\s+de)?|totalizando|dura[çc][aã]o(?:\s+de)?|com)\s*[:\-]?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:h(?:oras?)?|hrs?)\b/i,
        /\b(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:horas?(?:\s+aula)?|hrs?)\b/i,
        /\b(\d{1,3}(?:[.,]\d{1,2})?)h(?:\s|$|[.,;)])/i
      ];
      for (const rx of hoursPatterns) {
        const m = compact.match(rx);
        if (m) {
          const val = parseFloat(m[1].replace(',', '.'));
          if (Number.isFinite(val) && val > 0 && val <= 500) {
            hours = Math.round(val * 100) / 100;
            break;
          }
        }
      }
      if (!hours) {
        const minMatch = compact.match(/\b(\d{2,4})\s*minutos?\b/i);
        if (minMatch) {
          const mins = parseInt(minMatch[1], 10);
          if (mins > 0 && mins <= 30000) hours = Math.round((mins / 60) * 100) / 100;
        }
      }

      // 4. Modalidade / papel
      let role = 'Participante';
      if (/\bminicurso\b/i.test(compact)) role = 'Minicurso';
      else if (/\boficina\b/i.test(compact)) role = 'Oficina';
      else if (/\bpalestrante|ministrante|conferencista\b/i.test(compact)) role = 'Palestrante';
      else if (/\bapresenta[çc][aã]o\s+de\s+trabalho|comunica[çc][aã]o\s+oral|p[oô]ster|banner\b/i.test(compact)) role = 'Apresentação de Trabalho';
      else if (/\borganiza(?:dor|dora|[çc][aã]o)|comiss[aã]o\s+organizadora\b/i.test(compact)) role = 'Organizador';
      else if (/\bmonitor(?:a|ia)?\b/i.test(compact)) role = 'Monitoria';
      else if (/\bouvinte\b/i.test(compact)) role = 'Ouvinte';

      // 5. Data de emissão / realização
      const dateISO = parsePortugueseDateToISO(compact);

      // 6. Título do evento / atividade
      let title = '';
      const titlePatterns = [
        /(?:minicurso|oficina|palestra|mesa[\s-]redonda|curso|workshop|atividade)\s*(?:intitulad[oa]\s*)?["“']([^"”']{4,140})["”']/i,
        /(?:participou\s+(?:do|da|de)\s+(?:evento|minicurso|oficina|palestra|curso|workshop|atividade)?)\s*["“']?([^,.;\n"”']{5,130})/i,
        /(?:no\s+evento|do\s+evento)\s*["“']?([^,.;\n"”']{5,130})/i
      ];
      for (const rx of titlePatterns) {
        const m = compact.match(rx);
        if (m && m[1]) {
          const cand = m[1]
            .replace(/\s+(?:realizado|ocorrido|promovido|com\s+carga|em\s+\d{1,2}\s+de|no\s+per[ií]odo|na\s+modalidade).*$/i, '')
            .replace(/^["“'\s\-:]+|["”'\s\-:]+$/g, '')
            .trim();
          if (cand.length >= 4 && !/^(certificado|even3|ifmg)$/i.test(cand)) {
            title = cand.slice(0, 160);
            break;
          }
        }
      }
      if (!title) {
        title = cleanFileBase || 'Certificado ACC';
      }

      let category = 'Evento / Even3';
      if (/\b(escolavirtual|ev\.g|enap|fundacao\s+bradesco|funda[çc][aã]o\s+bradesco|alura|coursera|udemy|edX|curso\s+online|ead)\b/i.test(compact)) {
        category = 'Curso Online (EV.G / Bradesco / Outros)';
      } else if (/\b(monitor(?:a|ia)|ensino)\b/i.test(compact) || role === 'Monitoria') {
        category = 'Ensino / Monitoria';
      } else if (/\b(pibic|pibiti|inicia[çc][aã]o\s+cient[ií]fica|grupo\s+de\s+pesquisa)\b/i.test(compact)) {
        category = 'Pesquisa / Iniciação Científica';
      } else if (/\b(extens[aã]o|projeto\s+de\s+extens[aã]o)\b/i.test(compact)) {
        category = 'Extensão';
      } else if (/\b(visita\s+t[eé]cnica|est[aá]gio)\b/i.test(compact)) {
        category = 'Estágio / Visita Técnica';
      }

      return {
        title,
        category,
        event: '',
        role,
        hours,
        dateISO,
        code,
        url,
        status: 'pending',
        sourceFile: String(fileName || '').slice(0, 120)
      };
    }

    async function extractGenericPdfText(file) {
      const buffer = await file.arrayBuffer();
      const uint8 = new Uint8Array(buffer);

      if (typeof pdfjsLib !== 'undefined') {
        try {
          if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
            pdfjsLib.GlobalWorkerOptions.workerSrc =
              'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          }
          const pdf = await pdfjsLib.getDocument({
            data: uint8.slice(0),
            isEvalSupported: false
          }).promise;
          const pages = [];
          for (let p = 1; p <= Math.min(pdf.numPages, 6); p++) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            const txt = content.items.map(it => (it && it.str) ? it.str : '').join(' ');
            if (txt.trim()) pages.push(txt);
          }
          const combined = pages.join('\n').trim();
          if (combined) return combined;
        } catch (e) { /* fallback para motor nativo */ }
      }

      try {
        const nativeRes = await extractPdfViaNativeStreams(uint8);
        if (nativeRes && nativeRes.text) return nativeRes.text;
      } catch (e) {}

      return '';
    }

    async function importEven3PdfFiles(inputEl) {
      const files = Array.from((inputEl && inputEl.files) || []);
      if (!files.length) return;
      if (inputEl) inputEl.value = '';

      let added = 0;
      let skipped = 0;
      const existing = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];

      for (const file of files.slice(0, 30)) {
        const rawText = await extractGenericPdfText(file);
        const parsed = parseEven3CertificateText(rawText, file.name);
        const isDup = existing.some(c => {
          if (parsed.code && c.code && c.code.toLowerCase() === parsed.code.toLowerCase()) return true;
          return c.title.toLowerCase() === parsed.title.toLowerCase() &&
            c.dateISO === parsed.dateISO &&
            Number(c.hours) === Number(parsed.hours);
        });
        if (isDup) {
          skipped++;
          continue;
        }
        let localFileId = '';
        if (file.size <= STUDY_FILE_MAX_BYTES) {
          try {
            const db = await openStudyFilesDb();
            const fid = 'certpdf_' + uid();
            const rec = {
              id: fid,
              name: file.name || 'certificado.pdf',
              mimeType: 'application/pdf',
              size: file.size || 0,
              subjectKey: 'certificados_acc',
              createdAt: new Date().toISOString(),
              blob: file
            };
            await new Promise((resolve) => {
              const tx = db.transaction(STUDY_FILES_STORE, 'readwrite');
              tx.objectStore(STUDY_FILES_STORE).put(rec);
              tx.oncomplete = () => { localFileId = fid; resolve(); };
              tx.onerror = () => resolve();
            });
            db.close();
          } catch (_) {}
        }
        const cert = normalizeEven3Certificate({
          ...parsed,
          id: uid(),
          localFileId,
          addedAt: new Date().toISOString()
        });
        if (cert) {
          existing.unshift(cert);
          added++;
        }
      }

      state.even3Certificates = existing;
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();

      if (added > 0 && skipped > 0) {
        showToast(`${added} certificado(s) importado(s) · ${skipped} já existia(m).`, 'success');
      } else if (added > 0) {
        showToast(`${added} certificado(s) da Even3 importado(s)! Revise os campos se necessário.`, 'success');
      } else {
        showToast('Esses certificados já estavam cadastrados na sua lista.', 'info');
      }
    }

    function parseEven3BulkPaste(rawText) {
      const text = String(rawText || '').replace(/\r/g, '\n').trim();
      if (!text) return [];

      // Divide em blocos por linha em branco ou por ocorrências de links Even3 quando colados em lista compacta
      let blocks = text.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
      if (blocks.length === 1) {
        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        const urlLines = lines.filter(l => /even3\.com\.br\//i.test(l));
        if (urlLines.length >= 2) {
          blocks = [];
          let cur = [];
          for (const line of lines) {
            cur.push(line);
            if (/even3\.com\.br\//i.test(line)) {
              blocks.push(cur.join('\n'));
              cur = [];
            }
          }
          if (cur.length) blocks.push(cur.join('\n'));
        } else if (lines.length >= 2 && lines.every(l => l.length >= 4 && !/^https?:\/\//i.test(l))) {
          // Lista linha a linha (ex.: "Minicurso Git - 4h - 15/05/2026")
          const hourLines = lines.filter(l => /\d+(?:[.,]\d+)?\s*h(?:oras?)?\b/i.test(l) || /\d{1,2}\/\d{1,2}\/20\d{2}/.test(l));
          if (hourLines.length >= 2) blocks = lines;
        }
      }

      const parsedList = [];
      for (const block of blocks.slice(0, 50)) {
        const firstNonUrlLine = block
          .split('\n')
          .map(l => l.trim())
          .find(l => l && !/^https?:\/\//i.test(l) && !/^(?:www\.)?even3\.com\.br\//i.test(l) && !/^(?:baixar|download|validar|certificado|c[oó]digo)\b/i.test(l));
        const parsed = parseEven3CertificateText(block, '');
        if ((!parsed.title || parsed.title === 'Certificado Even3') && firstNonUrlLine) {
          parsed.title = firstNonUrlLine
            .replace(/\s*[\-–—|·]\s*\d{1,3}(?:[.,]\d{1,2})?\s*h(?:oras?)?.*$/i, '')
            .replace(/\s*[\-–—|·]\s*\d{1,2}\/\d{1,2}\/20\d{2}.*$/i, '')
            .trim()
            .slice(0, 160);
        }
        if (parsed.title === 'Certificado Even3' && parsed.code) {
          parsed.title = `Certificado Even3 (${parsed.code.slice(0, 16)})`;
        }
        if (parsed.title && (parsed.title !== 'Certificado Even3' || parsed.url || parsed.code || parsed.hours > 0)) {
          parsedList.push(parsed);
        }
      }
      return parsedList;
    }

    function saveEven3EmailFromUI(silent) {
      const input = document.getElementById('even3-email-input');
      const raw = String(input?.value || '').trim();
      if (!raw) {
        state.even3Email = '';
        saveState();
        renderActiveToolPanel();
        if (!silent) showToast('E-mail da Even3 removido.', 'info');
        return true;
      }
      const norm = normalizeEven3Email(raw);
      if (!norm) {
        showToast('Digite um e-mail válido (ex.: seunome@gmail.com).', 'error');
        input?.focus();
        return false;
      }
      state.even3Email = norm;
      saveState();
      renderActiveToolPanel();
      if (!silent) showToast('E-mail da Even3 salvo neste aparelho!', 'success');
      return true;
    }

    function useSuapEmailForEven3() {
      const suggested = deriveAcademicEmailFromProfile(state.studentProfile) || normalizeEven3Email(state.studentProfile?.email || '');
      if (!suggested) return;
      state.even3Email = suggested;
      saveState();
      renderActiveToolPanel();
      showToast(`E-mail ${suggested} vinculado à Even3!`, 'success');
    }

    function prepareEven3EmailLookup(ev) {
      const input = document.getElementById('even3-email-input');
      const raw = String(input?.value || state.even3Email || '').trim();
      if (raw) {
        const norm = normalizeEven3Email(raw);
        if (!norm) {
          if (ev) ev.preventDefault();
          showToast('Corrija o e-mail antes de buscar na Even3.', 'error');
          input?.focus();
          return;
        }
        state.even3Email = norm;
        saveState();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(norm).catch(() => {});
        }
        showToast('E-mail salvo e copiado! Cole na Even3 para receber seus certificados.', 'success');
      } else {
        showToast('Abrindo busca oficial de certificados por e-mail da Even3...', 'info');
      }
    }

    function toggleEven3PasteBox(show) {
      even3PasteOpen = Boolean(show);
      if (even3PasteOpen) even3FormOpen = false;
      renderActiveToolPanel();
      if (even3PasteOpen) {
        setTimeout(() => document.getElementById('even3-bulk-textarea')?.focus(), 40);
      }
    }

    function importEven3BulkPaste() {
      const ta = document.getElementById('even3-bulk-textarea');
      const raw = String(ta?.value || '').trim();
      if (!raw) {
        showToast('Cole o texto ou links dos certificados da Even3 primeiro.', 'error');
        ta?.focus();
        return;
      }
      const parsedItems = parseEven3BulkPaste(raw);
      if (!parsedItems.length) {
        showToast('Não encontrei certificados no texto colado. Tente colar o título, horas ou link da Even3.', 'error');
        return;
      }
      const existing = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      let added = 0;
      let skipped = 0;
      for (const parsed of parsedItems) {
        const isDup = existing.some(c => {
          if (parsed.code && c.code && c.code.toLowerCase() === parsed.code.toLowerCase()) return true;
          if (parsed.url && c.url && c.url.toLowerCase() === parsed.url.toLowerCase()) return true;
          return c.title.toLowerCase() === parsed.title.toLowerCase() &&
            c.dateISO === parsed.dateISO &&
            Number(c.hours) === Number(parsed.hours);
        });
        if (isDup) {
          skipped++;
          continue;
        }
        const cert = normalizeEven3Certificate({
          ...parsed,
          id: uid(),
          addedAt: new Date().toISOString()
        });
        if (cert) {
          existing.unshift(cert);
          added++;
        }
      }
      state.even3Certificates = existing;
      even3PasteOpen = false;
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      if (added > 0 && skipped > 0) {
        showToast(`${added} certificado(s) importado(s) · ${skipped} já existia(m).`, 'success');
      } else if (added > 0) {
        showToast(`${added} certificado(s) importado(s) do texto colado!`, 'success');
      } else {
        showToast('Todos os certificados colados já estavam salvos.', 'info');
      }
    }

    function toggleEven3Form(show, editId) {
      even3FormOpen = Boolean(show);
      if (even3FormOpen) even3PasteOpen = false;
      even3EditingId = editId ? String(editId) : '';
      renderActiveToolPanel();
      if (even3FormOpen) {
        setTimeout(() => document.getElementById('even3-f-title')?.focus(), 40);
      }
    }

    function onEven3UrlInput(val) {
      const codeInput = document.getElementById('even3-f-code');
      if (!codeInput || codeInput.value.trim()) return;
      const m = String(val || '').match(/even3\.com\.br\/(?:documentos|certificados?)\/([A-Za-z0-9._\-]{6,48})/i);
      if (m) codeInput.value = m[1];
    }

    function saveEven3CertificateForm(ev) {
      if (ev) ev.preventDefault();
      const title = String(document.getElementById('even3-f-title')?.value || '').trim();
      if (!title) {
        showToast('Informe o nome do evento ou atividade do certificado.', 'error');
        document.getElementById('even3-f-title')?.focus();
        return;
      }
      const hoursRaw = String(document.getElementById('even3-f-hours')?.value || '0').replace(',', '.');
      const hours = Number(hoursRaw);
      if (!Number.isFinite(hours) || hours < 0 || hours > 500) {
        showToast('Informe uma carga horária válida entre 0 e 500 horas.', 'error');
        document.getElementById('even3-f-hours')?.focus();
        return;
      }
      const urlRaw = String(document.getElementById('even3-f-url')?.value || '').trim();
      const urlClean = sanitizeExternalHttpUrl(urlRaw);
      if (urlRaw && !urlClean) {
        showToast('Link inválido. Use um endereço começando com https:// (ex.: https://www.even3.com.br/...).', 'error');
        document.getElementById('even3-f-url')?.focus();
        return;
      }

      const payload = {
        id: even3EditingId || uid(),
        title,
        category: String(document.getElementById('even3-f-category')?.value || 'Evento / Even3').trim(),
        event: String(document.getElementById('even3-f-event')?.value || '').trim(),
        role: String(document.getElementById('even3-f-role')?.value || 'Participante').trim(),
        hours,
        dateISO: String(document.getElementById('even3-f-date')?.value || '').trim(),
        code: String(document.getElementById('even3-f-code')?.value || '').trim(),
        url: urlClean,
        status: String(document.getElementById('even3-f-status')?.value || 'pending')
      };

      const list = Array.isArray(state.even3Certificates) ? [...state.even3Certificates] : [];
      const idx = even3EditingId ? list.findIndex(c => c.id === even3EditingId) : -1;
      const existingItem = idx >= 0 ? list[idx] : null;
      const normalized = normalizeEven3Certificate({
        ...payload,
        localFileId: existingItem?.localFileId || '',
        sourceFile: existingItem?.sourceFile || '',
        addedAt: existingItem?.addedAt || new Date().toISOString()
      });

      if (!normalized) return;
      if (idx >= 0) list[idx] = normalized;
      else list.unshift(normalized);

      state.even3Certificates = list;
      even3FormOpen = false;
      even3EditingId = '';
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      showToast(idx >= 0 ? 'Certificado Even3 atualizado!' : 'Certificado Even3 salvo!', 'success');
    }

    function cycleEven3Status(id) {
      const order = ['pending', 'sent', 'validated'];
      const list = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      const item = list.find(c => c.id === id);
      if (!item) return;
      const next = order[(order.indexOf(item.status) + 1) % order.length];
      item.status = next;
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
    }

    function copyEven3Code(id) {
      const list = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      const item = list.find(c => c.id === id);
      const val = String(item?.code || '').trim();
      if (!val) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val)
          .then(() => showToast('Código Even3 copiado!', 'success'))
          .catch(() => showToast('Código: ' + val, 'info'));
      } else {
        showToast('Código: ' + val, 'info');
      }
    }

    async function deleteEven3Certificate(id) {
      const list = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      const item = list.find(c => c.id === id);
      if (!item) return;
      const ok = await openConfirmDialog(
        'Remover certificado?',
        `Deseja remover "${item.title}" da sua lista de certificados Even3?`
      );
      if (!ok) return;
      state.even3Certificates = (Array.isArray(state.even3Certificates) ? state.even3Certificates : []).filter(c => c.id !== id);
      if (even3EditingId === id) {
        even3EditingId = '';
        even3FormOpen = false;
      }
      saveState();
      updateOptionsMenuMeta();
      renderActiveToolPanel();
      showToast('Certificado removido.', 'info');
    }

    function updateEven3HoursGoal(val) {
      state.even3HoursGoal = normalizeEven3HoursGoal(val);
      saveState();
      renderActiveToolPanel();
    }

    function setEven3Filter(statusKey) {
      even3FilterStatus = ['all', 'pending', 'sent', 'validated'].includes(statusKey) ? statusKey : 'all';
      renderActiveToolPanel();
    }

    function setEven3Search(val) {
      even3SearchQuery = String(val || '');
      renderActiveToolPanel();
      const input = document.getElementById('even3-search-input');
      if (input) {
        input.focus();
        const len = input.value.length;
        try { input.setSelectionRange(len, len); } catch (e) {}
      }
    }

    function buildEven3Csv(certs) {
      const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['Título / Atividade', 'Categoria ACC', 'Evento / Instituição', 'Modalidade', 'Carga Horária (h)', 'Data', 'Status SUAP/ACC', 'Código Validação', 'Link'];
      const rows = (certs || []).map(c => [
        c.title,
        c.category || 'Evento / Even3',
        c.event || '',
        c.role || 'Participante',
        String(Number(c.hours) || 0).replace('.', ','),
        c.dateISO ? formatDateBR(c.dateISO) : '',
        (EVEN3_STATUS_META[c.status] || EVEN3_STATUS_META.pending).label,
        c.code || '',
        c.url || ''
      ]);
      return '\uFEFF' + [header, ...rows].map(r => r.map(esc).join(';')).join('\n');
    }

    function exportEven3Csv() {
      const certs = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      if (!certs.length) {
        showToast('Adicione pelo menos um certificado antes de exportar.', 'info');
        return;
      }
      const csv = buildEven3Csv(certs);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `certificados-even3-${toLocalISO(new Date())}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Planilha CSV de certificados exportada!', 'success');
    }

    function renderToolCertificatesHTML() {
      const certs = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      const sum = computeEven3Summary(certs, state.even3HoursGoal);
      const editingItem = even3EditingId ? certs.find(c => c.id === even3EditingId) : null;

      const q = even3SearchQuery.trim().toLowerCase();
      const filtered = certs.filter(c => {
        if (even3FilterStatus !== 'all' && c.status !== even3FilterStatus) return false;
        if (!q) return true;
        return [c.title, c.event, c.role, c.code].some(v => String(v || '').toLowerCase().includes(q));
      });

      const filterBtns = [
        { k: 'all', label: `Todos (${sum.count})` },
        { k: 'pending', label: `Pendentes (${sum.pendingCount})` },
        { k: 'sent', label: `Enviados (${sum.sentCount})` },
        { k: 'validated', label: `Validados (${sum.validatedCount})` }
      ].map(f => {
        const active = even3FilterStatus === f.k;
        return `<button type="button" onclick="setEven3Filter('${f.k}')"
          class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${active ? 'bg-teal-600 text-white shadow-sm' : 'text-muted hover:text-teal-400'}">${f.label}</button>`;
      }).join('');

      const roleOptions = EVEN3_ROLES.map(r => {
        const sel = (editingItem?.role || 'Participante') === r ? 'selected' : '';
        return `<option value="${escapeHTML(r)}" ${sel}>${escapeHTML(r)}</option>`;
      }).join('');

      const categoryOptions = ACC_CATEGORIES.map(cat => {
        const sel = (editingItem?.category || 'Evento / Even3') === cat ? 'selected' : '';
        return `<option value="${escapeHTML(cat)}" ${sel}>${escapeHTML(cat)}</option>`;
      }).join('');

      const categoryChipsHtml = Object.entries(sum.byCategory || {}).length
        ? `<div class="flex flex-wrap gap-1.5 pt-1">
            ${Object.entries(sum.byCategory).map(([cat, hrs]) =>
              `<span class="px-2 py-0.5 rounded-lg text-[10px] font-semibold surface-card text-muted tabular-nums">${escapeHTML(cat)}: <strong class="text-teal-500">${escapeHTML(formatEven3Hours(hrs))}</strong></span>`
            ).join('')}
           </div>`
        : '';

      const formHtml = even3FormOpen ? `
        <form id="even3-cert-form" onsubmit="saveEven3CertificateForm(event)" class="p-4 rounded-2xl surface-subtle space-y-3 border" style="border-color: var(--border-subtle);">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs font-extrabold">${editingItem ? 'Editar certificado / atividade ACC' : 'Adicionar certificado / atividade ACC'}</h4>
            <button type="button" onclick="toggleEven3Form(false)" class="text-xs text-muted hover:text-rose-400 font-bold">Cancelar</button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="sm:col-span-2">
              <label for="even3-f-title" class="block text-[11px] font-bold text-muted mb-1">Título da atividade ou certificado *</label>
              <input id="even3-f-title" type="text" required maxlength="180" value="${escapeHTML(editingItem?.title || '')}"
                placeholder="Ex.: Curso Python (EV.G / Bradesco), Monitoria ou Minicurso SEMAC"
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>

            <div>
              <label for="even3-f-category" class="block text-[11px] font-bold text-muted mb-1">Categoria ACC</label>
              <select id="even3-f-category" class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500">
                ${categoryOptions}
              </select>
            </div>

            <div>
              <label for="even3-f-event" class="block text-[11px] font-bold text-muted mb-1">Evento / Plataforma / Instituição</label>
              <input id="even3-f-event" type="text" maxlength="140" value="${escapeHTML(editingItem?.event || '')}"
                placeholder="Ex.: IFMG, EV.G ENAP, Fundação Bradesco, Even3..."
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>

            <div>
              <label for="even3-f-role" class="block text-[11px] font-bold text-muted mb-1">Modalidade</label>
              <select id="even3-f-role" class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500">
                ${roleOptions}
              </select>
            </div>

            <div>
              <label for="even3-f-hours" class="block text-[11px] font-bold text-muted mb-1">Carga horária (horas)</label>
              <input id="even3-f-hours" type="number" step="0.5" min="0" max="500" value="${escapeHTML(String(editingItem?.hours ?? 4))}"
                class="w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>

            <div>
              <label for="even3-f-date" class="block text-[11px] font-bold text-muted mb-1">Data de emissão / evento</label>
              <input id="even3-f-date" type="date" value="${escapeHTML(editingItem?.dateISO || '')}"
                class="w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>

            <div>
              <label for="even3-f-url" class="block text-[11px] font-bold text-muted mb-1">Link na Even3 (opcional)</label>
              <input id="even3-f-url" type="url" maxlength="500" value="${escapeHTML(editingItem?.url || '')}"
                oninput="onEven3UrlInput(this.value)"
                placeholder="https://www.even3.com.br/documentos/..."
                class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>

            <div>
              <label for="even3-f-code" class="block text-[11px] font-bold text-muted mb-1">Código de validação Even3</label>
              <input id="even3-f-code" type="text" maxlength="80" value="${escapeHTML(editingItem?.code || '')}"
                placeholder="Ex.: 123456.7890123.4.5.67890123"
                class="w-full px-3 py-2 rounded-xl text-xs font-mono surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>

            <div class="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div class="flex items-center gap-2">
                <label for="even3-f-status" class="text-[11px] font-bold text-muted">Situação no SUAP (ACC):</label>
                <select id="even3-f-status" class="px-2.5 py-1.5 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500">
                  <option value="pending" ${(editingItem?.status || 'pending') === 'pending' ? 'selected' : ''}>Pendente de envio</option>
                  <option value="sent" ${editingItem?.status === 'sent' ? 'selected' : ''}>Enviado no SUAP</option>
                  <option value="validated" ${editingItem?.status === 'validated' ? 'selected' : ''}>Validado (ACC)</option>
                </select>
              </div>
              <button type="submit"
                class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
                ${editingItem ? 'Salvar alterações' : 'Salvar certificado'}
              </button>
            </div>
          </div>
        </form>
      ` : '';

      const listHtml = filtered.length ? `
        <div class="divide-y rounded-2xl surface-subtle overflow-hidden" style="border-color: var(--border-subtle);">
          ${filtered.map(c => {
            const st = EVEN3_STATUS_META[c.status] || EVEN3_STATUS_META.pending;
            const metaParts = [
              c.category || 'Evento / Even3',
              c.role || 'Participante',
              c.event || '',
              c.dateISO ? formatDateBR(c.dateISO) : '',
              c.code ? `Cód. ${c.code}` : ''
            ].filter(Boolean);
            const openHref = c.url || 'https://www.even3.com.br/documentos/';
            const openLabel = c.url ? 'Abrir link' : 'Validar Even3';
            return `
              <div class="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="border-color: var(--border-subtle);">
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-baseline gap-2 min-w-0">
                    <h4 class="text-xs sm:text-[13px] font-extrabold truncate">${escapeHTML(c.title)}</h4>
                    <span class="text-xs font-mono font-extrabold text-teal-600 dark:text-teal-400 tabular-nums shrink-0">${escapeHTML(formatEven3Hours(c.hours))}</span>
                  </div>
                  <p class="text-[11px] text-muted truncate">
                    ${metaParts.map(p => escapeHTML(p)).join(' · ')}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button type="button" onclick="cycleEven3Status('${escapeHTML(c.id)}')" title="Clique para alternar situação no SUAP (Pendente → Enviado → Validado)"
                    class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card hover:border-teal-500/50 transition whitespace-nowrap ${st.textCls}">
                    ${escapeHTML(st.short)}
                  </button>
                  ${c.code ? `
                    <button type="button" onclick="copyEven3Code('${escapeHTML(c.id)}')" title="Copiar código de validação Even3"
                      class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card text-muted hover:text-teal-400 transition whitespace-nowrap">
                      Copiar código
                    </button>` : ''}
                  ${c.localFileId ? `
                    <button type="button" onclick="openSavedStudyFile('${escapeHTML(c.localFileId)}', false)" title="Abrir PDF salvo offline neste aparelho"
                      class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition whitespace-nowrap">
                      PDF local
                    </button>` : ''}
                  ${(c.url || c.code) ? `
                  <a href="${escapeHTML(openHref)}" target="_blank" rel="noopener noreferrer"
                    class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card text-muted hover:text-teal-400 transition whitespace-nowrap">
                    ${openLabel} ↗
                  </a>` : ''}
                  <button type="button" onclick="toggleEven3Form(true, '${escapeHTML(c.id)}')"
                    class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card text-muted hover:text-teal-400 transition whitespace-nowrap">
                    Editar
                  </button>
                  <button type="button" onclick="deleteEven3Certificate('${escapeHTML(c.id)}')" aria-label="Remover certificado ${escapeHTML(c.title)}"
                    class="px-2 py-1.5 rounded-lg text-[11px] font-bold surface-card text-muted hover:text-rose-400 transition">
                    ✕
                  </button>
                </div>
              </div>`;
          }).join('')}
        </div>
      ` : (certs.length ? `
        <div class="p-6 rounded-2xl surface-subtle text-center text-xs text-muted">
          Nenhum certificado encontrado neste filtro.
        </div>
      ` : `
        <div class="p-6 sm:p-8 rounded-2xl surface-subtle text-center space-y-3">
          <h4 class="text-sm font-extrabold">Nenhum certificado Even3 salvo ainda</h4>
          <p class="text-xs text-muted max-w-lg mx-auto leading-relaxed">
            Baixe seus certificados em PDF na Even3 e importe todos de uma vez aqui — o Radar lê carga horária, data e código de autenticação direto no seu navegador (100% local) para você controlar suas horas complementares (ACC).
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <label for="even3-pdf-input" class="cursor-pointer px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
              Importar PDF(s) da Even3
            </label>
            <button type="button" onclick="toggleEven3Form(true)"
              class="px-4 py-2 rounded-xl text-xs font-bold surface-card hover:border-teal-500/50 transition whitespace-nowrap">
              Adicionar manualmente
            </button>
          </div>
        </div>
      `);

      const academicSuggestedEmail = deriveAcademicEmailFromProfile(state.studentProfile) || normalizeEven3Email(state.studentProfile?.email || '');
      const savedEmail = normalizeEven3Email(state.even3Email || '');
      const canUseAcademicEmail = Boolean(academicSuggestedEmail && academicSuggestedEmail !== savedEmail);

      const pasteBoxHtml = even3PasteOpen ? `
        <div id="even3-bulk-paste-box" class="p-4 rounded-2xl surface-subtle space-y-3 border" style="border-color: var(--border-subtle);">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h4 class="text-xs font-extrabold">Colar lista ou links de certificados da Even3</h4>
              <p class="text-[11px] text-muted mt-0.5">Copie os certificados do e-mail ou da página da Even3 (títulos, carga horária, datas ou links) e cole abaixo.</p>
            </div>
            <button type="button" onclick="toggleEven3PasteBox(false)" class="text-xs text-muted hover:text-rose-400 font-bold shrink-0">Cancelar</button>
          </div>
          <label for="even3-bulk-textarea" class="sr-only">Texto ou links dos certificados da Even3</label>
          <textarea id="even3-bulk-textarea" rows="5"
            placeholder="Exemplo:&#10;Minicurso de Python — IX SEMAC · 8 horas · 15/10/2025&#10;https://www.even3.com.br/documentos/123456.7890123.4.5.67890123&#10;&#10;Oficina de Git — 4h — 20/11/2025"
            class="w-full px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500 leading-relaxed"></textarea>
          <div class="flex items-center justify-end gap-2">
            <button type="button" onclick="importEven3BulkPaste()"
              class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
              Importar certificados colados
            </button>
          </div>
        </div>
      ` : '';

      return `
        <input id="even3-pdf-input" type="file" accept=".pdf,application/pdf" multiple onchange="importEven3PdfFiles(this)" class="hidden" />

        <div class="p-4 rounded-2xl surface-subtle space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label for="even3-email-input" class="text-xs font-extrabold">E-mail vinculado à Even3 (pessoal ou @academico.ifmg.edu.br)</label>
              <p class="text-[11px] text-muted">Salve seu e-mail para buscar e validar seus certificados na Even3 em 1 clique.</p>
            </div>
            ${canUseAcademicEmail ? `
              <button type="button" onclick="useSuapEmailForEven3()"
                class="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline whitespace-nowrap">
                Usar ${escapeHTML(academicSuggestedEmail)}
              </button>` : ''}
          </div>
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input id="even3-email-input" type="email" maxlength="160" value="${escapeHTML(savedEmail)}"
              placeholder="matricula@academico.ifmg.edu.br ou seu e-mail"
              onkeydown="if(event.key==='Enter'){event.preventDefault();saveEven3EmailFromUI();}"
              class="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500 privacy-blur" />
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <button type="button" onclick="saveEven3EmailFromUI()"
                class="px-3 py-2 rounded-xl text-xs font-bold surface-card hover:border-teal-500/50 transition whitespace-nowrap">
                Salvar e-mail
              </button>
              <a href="https://www.even3.com.br/certificate/" target="_blank" rel="noopener noreferrer" onclick="prepareEven3EmailLookup(event)"
                class="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap text-center">
                Buscar na Even3 ↗
              </a>
            </div>
          </div>
          <p class="text-[11px] text-muted leading-relaxed">
            Ao tocar em <strong>Buscar na Even3 ↗</strong>, seu e-mail é copiado automaticamente. Importe seus <strong>PDFs</strong> ou cole links abaixo.
          </p>
        </div>

        <div class="p-4 rounded-2xl surface-subtle space-y-3">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p class="text-[11px] font-bold text-muted">Horas complementares (ACC) acumuladas</p>
              <div class="flex items-baseline gap-2 mt-0.5">
                <span class="text-xl sm:text-2xl font-extrabold font-mono tabular-nums">${escapeHTML(formatEven3Hours(sum.totalHours))}</span>
                <span class="text-xs font-mono text-muted tabular-nums">de ${escapeHTML(formatEven3Hours(sum.goalHours))} (${sum.pct}%)</span>
              </div>
              <p class="text-[11px] text-muted mt-1 tabular-nums">
                Validados: <strong class="text-emerald-600 dark:text-emerald-400 font-mono">${escapeHTML(formatEven3Hours(sum.validatedHours))}</strong>
                · Enviados: <strong class="text-sky-600 dark:text-sky-400 font-mono">${escapeHTML(formatEven3Hours(sum.sentHours))}</strong>
                · Pendentes: <strong class="text-amber-600 dark:text-amber-400 font-mono">${escapeHTML(formatEven3Hours(sum.pendingHours))}</strong>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <label for="even3-goal-input" class="text-[11px] font-bold text-muted whitespace-nowrap">Meta ACC (h):</label>
              <input id="even3-goal-input" type="number" min="1" max="2000" step="1" value="${escapeHTML(String(sum.goalHours))}"
                onchange="updateEven3HoursGoal(this.value)"
                class="w-20 px-2.5 py-1.5 rounded-xl text-xs font-mono tabular-nums surface-card outline-none focus:ring-2 focus:ring-teal-500 text-center" />
            </div>
          </div>
          <div class="h-2 rounded-full overflow-hidden" style="background: var(--border-subtle);">
            <div class="h-full rounded-full bg-teal-500 transition-all" style="width: ${sum.pct}%;"></div>
          </div>
          ${categoryChipsHtml}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <label for="even3-pdf-input" class="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
              Importar PDF(s) Even3
            </label>
            <button type="button" onclick="toggleEven3PasteBox(!even3PasteOpen)"
              class="px-3.5 py-2 rounded-xl text-xs font-bold surface-subtle hover:border-teal-500/50 transition whitespace-nowrap">
              ${even3PasteOpen ? 'Fechar área de colagem' : 'Colar lista / links'}
            </button>
            <button type="button" onclick="toggleEven3Form(!even3FormOpen)"
              class="px-3.5 py-2 rounded-xl text-xs font-bold surface-subtle hover:border-teal-500/50 transition whitespace-nowrap">
              ${even3FormOpen ? 'Fechar formulário' : '+ Adicionar certificado'}
            </button>
            ${certs.length ? `
              <button type="button" onclick="exportEven3Csv()"
                class="px-3 py-2 rounded-xl text-xs font-bold surface-subtle hover:border-teal-500/50 text-muted hover:text-teal-400 transition whitespace-nowrap">
                Exportar CSV
              </button>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-3 text-[11px] font-bold">
            <a href="https://www.even3.com.br/documentos/" target="_blank" rel="noopener noreferrer"
              class="text-muted hover:text-teal-400 hover:underline whitespace-nowrap">
              Validar código Even3 ↗
            </a>
          </div>
        </div>

        ${pasteBoxHtml}
        ${formHtml}

        ${certs.length ? `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="inline-flex items-center gap-1 p-1 rounded-xl surface-subtle overflow-x-auto no-scrollbar" role="group" aria-label="Filtrar certificados por status">
              ${filterBtns}
            </div>
            <input id="even3-search-input" type="search" value="${escapeHTML(even3SearchQuery)}"
              oninput="setEven3Search(this.value)"
              placeholder="Buscar por evento ou código..."
              aria-label="Buscar certificados Even3"
              class="w-full sm:w-56 px-3 py-1.5 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
          </div>
        ` : ''}

        ${listHtml}
      `;
    }

    function deriveAcademicEmailFromProfile(profile) {
      if (!profile || typeof profile !== 'object') return '';
      const rawMail = normalizeEven3Email(profile.email || '');
      if (rawMail && /@(academico\.)?ifmg\.edu\.br$/i.test(rawMail)) return rawMail;
      const matDigits = String(profile.matricula || '').replace(/\D+/g, '');
      if (matDigits.length >= 5 && matDigits.length <= 16) {
        return `${matDigits}@academico.ifmg.edu.br`;
      }
      return '';
    }

    function ensureFirebaseAuth() {
      if (firebaseAuth && firebaseAuthLib) {
        return Promise.resolve({ auth: firebaseAuth, authLib: firebaseAuthLib });
      }
      if (firebaseAuthInitPromise) return firebaseAuthInitPromise;
      firebaseAuthInitPromise = (async () => {
        const cfgRes = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
        if (!cfgRes.ok) {
          throw new Error('Configuração do Firebase não encontrada neste servidor.');
        }
        const firebaseConfig = await cfgRes.json();
        const [appMod, authMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js'),
        ]);
        const existingApps = appMod.getApps ? appMod.getApps() : [];
        firebaseApp = existingApps.length ? existingApps[0] : appMod.initializeApp(firebaseConfig);
        firebaseAuth = authMod.getAuth(firebaseApp);
        firebaseAuthLib = authMod;
        if (!firebaseAuthStateBound) {
          firebaseAuthStateBound = true;
          authMod.onAuthStateChanged(firebaseAuth, (user) => {
            handleFirebaseAuthStateChanged(user);
          });
        }
        return { auth: firebaseAuth, authLib: firebaseAuthLib };
      })().catch((err) => {
        firebaseAuthInitPromise = null;
        throw err;
      });
      return firebaseAuthInitPromise;
    }

    /* ================= FIREBASE FIRESTORE (NUVEM PRIVADA POR ALUNO) ================= */
    const FIRESTORE_OP = {
      CREATE: 'create',
      UPDATE: 'update',
      DELETE: 'delete',
      LIST: 'list',
      GET: 'get',
      WRITE: 'write',
    };

    function handleFirestoreError(error, operationType, path) {
      const curUser = firebaseAuth ? firebaseAuth.currentUser : null;
      const errInfo = {
        error: error instanceof Error ? error.message : String(error),
        authInfo: {
          userId: curUser ? curUser.uid : null,
          email: curUser ? curUser.email : null,
          emailVerified: curUser ? curUser.emailVerified : null,
          isAnonymous: curUser ? curUser.isAnonymous : null,
          tenantId: curUser ? curUser.tenantId : null,
          providerInfo: (curUser && Array.isArray(curUser.providerData))
            ? curUser.providerData.map(p => ({ providerId: p.providerId, email: p.email }))
            : [],
        },
        operationType,
        path,
      };
      console.error('Firestore Error: ', JSON.stringify(errInfo));
      throw new Error(JSON.stringify(errInfo));
    }

    function ensureFirebaseFirestore() {
      if (firebaseFirestoreDb && firebaseFirestoreLib) {
        return Promise.resolve({ db: firebaseFirestoreDb, fsLib: firebaseFirestoreLib, auth: firebaseAuth, authLib: firebaseAuthLib });
      }
      if (firestoreInitPromise) return firestoreInitPromise;
      firestoreInitPromise = (async () => {
        const [{ auth, authLib }, cfgRes, fsMod] = await Promise.all([
          ensureFirebaseAuth(),
          fetch('./firebase-applet-config.json', { cache: 'no-store' }),
          import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js'),
        ]);
        const firebaseConfig = cfgRes.ok ? await cfgRes.json() : {};
        firebaseFirestoreDb = firebaseConfig.firestoreDatabaseId
          ? fsMod.getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId)
          : fsMod.getFirestore(firebaseApp);
        firebaseFirestoreLib = fsMod;
        return { db: firebaseFirestoreDb, fsLib: firebaseFirestoreLib, auth, authLib };
      })().catch((err) => {
        firestoreInitPromise = null;
        throw err;
      });
      return firestoreInitPromise;
    }

    /* ----- Firebase Cloud Messaging (FCM) & Preferências Push Privadas no Firestore ----- */
    let firebaseMessaging = null;
    let firebaseMessagingLib = null;
    let fcmInitPromise = null;
    let fcmSyncBusy = false;
    let cachedServerVapidKey = null;

    function isStaticGithubPagesHost() {
      return /\.github\.io$/i.test(String(location.hostname || '')) || location.protocol === 'file:';
    }

    async function fetchServerVapidKey() {
      if (cachedServerVapidKey !== null) return cachedServerVapidKey;
      if (isStaticGithubPagesHost()) {
        cachedServerVapidKey = '';
        return '';
      }
      try {
        const res = await fetch('./api/push/config', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          cachedServerVapidKey = String(data?.vapidKey || '').trim();
          return cachedServerVapidKey;
        }
      } catch (e) {}
      cachedServerVapidKey = '';
      return '';
    }

    function ensureFirebaseMessaging() {
      if (firebaseMessaging && firebaseMessagingLib) {
        return Promise.resolve({ messaging: firebaseMessaging, msgLib: firebaseMessagingLib });
      }
      if (fcmInitPromise) return fcmInitPromise;
      fcmInitPromise = (async () => {
        await ensureFirebaseAuth();
        const msgMod = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging.js');
        const supported = await msgMod.isSupported().catch(() => false);
        if (!supported) return { messaging: null, msgLib: msgMod };
        firebaseMessaging = msgMod.getMessaging(firebaseApp);
        firebaseMessagingLib = msgMod;
        msgMod.onMessage(firebaseMessaging, payload => {
          const notif = payload?.notification || payload?.data || {};
          const tab = String(payload?.data?.tab || 'overview');
          const kind = ['suap', 'moodle', 'weekly', 'fcm'].includes(payload?.data?.kind) ? payload.data.kind : 'fcm';
          pushChangeNotification({
            kind,
            title: String(notif.title || 'Radar do Estudante').slice(0, 120),
            body: String(notif.body || 'Nova atualização acadêmica recebida via FCM.').slice(0, 320),
            tab
          });
        });
        return { messaging: firebaseMessaging, msgLib: firebaseMessagingLib };
      })().catch(() => {
        fcmInitPromise = null;
        return { messaging: null, msgLib: null };
      });
      return fcmInitPromise;
    }

    function buildFirestorePushSettingsPayload(ownerUid, fsLib, existingCreatedAt, fcmToken) {
      const prefs = state.notifPrefs || {};
      const hourNum = Number(prefs.weeklyDigestHour);
      const weeklySundayHour = Number.isInteger(hourNum) && hourNum >= 17 && hourNum <= 22 ? hourNum : 19;
      let tz = 'America/Sao_Paulo';
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
      } catch (e) {}
      const digest = buildWeeklySundayDigest(state, new Date());
      return {
        ownerId: String(ownerUid).slice(0, 128),
        schemaVersion: 1,
        fcmToken: String(fcmToken || '').slice(0, 512),
        pushEnabled: getNotificationPermissionState() === 'granted',
        notifyGrades: prefs.grades !== false,
        notifyMoodle1Day: prefs.moodle1Day !== false,
        notifyWeeklySunday: prefs.weeklyDigest !== false,
        weeklySundayHour,
        timezone: String(tz).slice(0, 64),
        upcomingSummary: String(digest.body || '').slice(0, 600),
        createdAt: existingCreatedAt || fsLib.serverTimestamp(),
        updatedAt: fsLib.serverTimestamp()
      };
    }

    async function registerFcmAndSyncPushSettings({ interactiveAuth = true } = {}) {
      if (fcmSyncBusy) return null;
      fcmSyncBusy = true;
      let docPath = '';
      try {
        if (interactiveAuth && 'Notification' in window && Notification.permission === 'default') {
          await Notification.requestPermission().catch(() => {});
        }

        let fcmToken = '';
        if (getNotificationPermissionState() === 'granted') {
          const [{ messaging, msgLib }, vapidKey] = await Promise.all([
            ensureFirebaseMessaging(),
            fetchServerVapidKey()
          ]);
          if (messaging && msgLib && vapidKey && 'serviceWorker' in navigator) {
            try {
              const swReg = await navigator.serviceWorker.ready;
              const tok = await msgLib.getToken(messaging, {
                vapidKey,
                serviceWorkerRegistration: swReg
              });
              if (tok) fcmToken = String(tok).slice(0, 512);
            } catch (tokErr) {}
          }
        }

        let db, fsLib, user;
        if (interactiveAuth) {
          ({ db, fsLib, user } = await ensureAuthenticatedUserForFirestore());
        } else {
          const init = await ensureFirebaseFirestore().catch(() => null);
          if (!init || !init.auth || !init.auth.currentUser) return null;
          ({ db, fsLib } = init);
          user = init.auth.currentUser;
        }

        docPath = `users/${user.uid}/push/settings`;
        const ref = fsLib.doc(db, 'users', user.uid, 'push', 'settings');
        let existingSnap = null;
        try {
          existingSnap = await fsLib.getDoc(ref);
        } catch (readErr) {
          handleFirestoreError(readErr, FIRESTORE_OP.GET, docPath);
        }
        const existingData = existingSnap && existingSnap.exists() ? existingSnap.data() : null;
        const tokenToSave = fcmToken || (existingData && existingData.fcmToken) || '';
        const payload = buildFirestorePushSettingsPayload(user.uid, fsLib, existingData ? existingData.createdAt : null, tokenToSave);

        try {
          if (existingSnap && existingSnap.exists()) {
            await fsLib.updateDoc(ref, payload);
          } else {
            await fsLib.setDoc(ref, payload);
          }
        } catch (writeErr) {
          handleFirestoreError(writeErr, existingSnap && existingSnap.exists() ? FIRESTORE_OP.UPDATE : FIRESTORE_OP.CREATE, docPath);
        }

        state.notifPrefs.fcmTokenPreview = tokenToSave ? `${tokenToSave.slice(0, 8)}…${tokenToSave.slice(-4)}` : '';
        state.notifPrefs.fcmSyncedAt = new Date().toISOString();
        state.notifPrefs.fcmStatus = tokenToSave ? 'active_token' : 'prefs_synced';
        saveState();
        if (!document.getElementById('modal-notifications')?.classList.contains('hidden')) {
          renderNotificationsModal();
        }
        if (interactiveAuth) {
          showToast(
            tokenToSave
              ? 'FCM ativo e preferências de push salvas no Firebase!'
              : 'Preferências de push sincronizadas no Firebase!',
            'success'
          );
        }
        return { synced: true, hasToken: Boolean(tokenToSave) };
      } catch (err) {
        if (interactiveAuth) {
          const msg = String((err && err.message) || '');
          const friendly = msg.includes('unauthorized-domain')
            ? 'Use o endereço oficial do app para vincular o FCM à sua conta Google.'
            : 'Não foi possível sincronizar o FCM agora. Verifique seu login Google.';
          showToast(friendly, 'error');
        }
        return null;
      } finally {
        fcmSyncBusy = false;
      }
    }

    function syncPushSettingsToFirestoreIfSignedIn() {
      if (!firebaseAuth || !firebaseAuth.currentUser) return;
      registerFcmAndSyncPushSettings({ interactiveAuth: false }).catch(() => {});
    }

    let firebaseAuthStateBound = false;
    let workspaceSnapshotUnsub = null;
    let autoCloudSyncTimer = null;
    let suppressCloudAutoPush = false;
    let lastSyncedWorkspaceFingerprint = '';
    let activeCloudUserUid = '';

    function computeWorkspaceSyncFingerprint(appState) {
      const p = appState?.studentProfile || {};
      const compact = {
        campus: String(p.campus || 'IFMG').slice(0, 120),
        studentName: String(p.nomeUsual || '').slice(0, 120),
        course: String(p.curso || '').slice(0, 140),
        subjects: (Array.isArray(appState?.subjects) ? appState.subjects : []).slice(0, 60).map(s => ({
          id: String(s.id || ''),
          name: String(s.name || ''),
          meta: s.meta || {},
          stages: (Array.isArray(s.stages) ? s.stages : []).slice(0, 4).map(st => ({
            nota: Number(st?.nota) || 0,
            rec: Number(st?.rec) || 0,
            faltas: st?.faltas ?? null,
            items: Array.isArray(st?.items) ? st.items.slice(0, 20) : []
          }))
        })),
        schedule: (Array.isArray(appState?.schedule) ? appState.schedule : []).slice(0, 80).map(sc => ({
          id: String(sc.id || ''),
          day: Number(sc.day) || 1,
          start: String(sc.start || ''),
          end: String(sc.end || ''),
          subject: String(sc.subject || sc.subjectName || ''),
          subjectId: String(sc.subjectId || ''),
          room: String(sc.room || ''),
          teacher: String(sc.teacher || ''),
          classType: String(sc.classType || 'teorica'),
          color: String(sc.color || 'teal'),
          source: String(sc.source || 'manual')
        })),
        tasks: (Array.isArray(appState?.tasks) ? appState.tasks : []).slice(0, 200).map(t => ({
          id: String(t.id || ''),
          uidIcs: String(t.uidIcs || ''),
          title: String(t.title || ''),
          source: String(t.source || 'extra'),
          category: String(t.category || ''),
          subjectId: String(t.subjectId || ''),
          dueDate: String(t.dueDate || t.date || ''),
          priority: String(t.priority || 'media'),
          status: String(t.status || 'todo'),
          description: String(t.description || '')
        })),
        notes: Object.entries(appState?.subjectNotes || {}).slice(0, 150).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({
          id: k,
          text: String(v?.text || ''),
          links: Array.isArray(v?.links) ? v.links.slice(0, 20).map(l => ({ title: String(l.title || l.label || ''), url: String(l.url || '') })) : []
        })),
        certificates: (Array.isArray(appState?.even3Certificates) ? appState.even3Certificates : []).slice(0, 200).map(c => ({
          code: String(c.code || ''),
          title: String(c.title || ''),
          category: String(c.category || ''),
          hours: Number(c.hours) || 0
        })),
        flashcards: (Array.isArray(appState?.flashcards) ? appState.flashcards : []).slice(0, 200).map(f => ({
          id: String(f.id || ''),
          front: String(f.front || ''),
          back: String(f.back || ''),
          hits: Number(f.hits) || 0,
          reviews: Number(f.reviews) || 0
        }))
      };
      return JSON.stringify(compact);
    }

    function hasMeaningfulWorkspaceData(appState) {
      return Boolean(
        (appState?.subjects && appState.subjects.length > 0) ||
        (appState?.tasks && appState.tasks.length > 0) ||
        (appState?.schedule && appState.schedule.length > 0) ||
        (appState?.even3Certificates && appState.even3Certificates.length > 0) ||
        (appState?.subjectNotes && Object.keys(appState.subjectNotes).length > 0)
      );
    }

    function mergeRemoteWorkspaceIntoState(localState, remoteDoc) {
      if (!remoteDoc || typeof remoteDoc !== 'object') return { changed: false, needsPushBack: false };
      const beforeFp = computeWorkspaceSyncFingerprint(localState);
      let needsPushBack = false;
      const remoteClientTs = Date.parse(remoteDoc.clientUpdatedAt || '') ||
        (remoteDoc.updatedAt && typeof remoteDoc.updatedAt.toMillis === 'function' ? remoteDoc.updatedAt.toMillis() : 0);
      const localClientTs = Date.parse(localState.workspaceUpdatedAt || '') || 0;
      const localIsNewer = localClientTs > 0 && remoteClientTs > 0 && (localClientTs > remoteClientTs + 1500);

      if (remoteDoc.studentName || remoteDoc.course || remoteDoc.campus) {
        localState.studentProfile = normalizeStudentProfile({
          ...(localState.studentProfile || {}),
          nomeUsual: (localIsNewer && localState.studentProfile?.nomeUsual) ? localState.studentProfile.nomeUsual : (remoteDoc.studentName || localState.studentProfile?.nomeUsual || ''),
          curso: (localIsNewer && localState.studentProfile?.curso) ? localState.studentProfile.curso : (remoteDoc.course || localState.studentProfile?.curso || ''),
          campus: (localIsNewer && localState.studentProfile?.campus) ? localState.studentProfile.campus : (remoteDoc.campus || localState.studentProfile?.campus || ''),
        });
      }

      // 1) Disciplinas & Notas (boletim completo com etapas/recuperações/faltas e proteção anti-conflito offline)
      if (Array.isArray(remoteDoc.subjects) && remoteDoc.subjects.length > 0) {
        const localByKey = new Map();
        (localState.subjects || []).forEach(s => {
          localByKey.set(String(s.id), s);
          localByKey.set('n:' + normalizeText(s.name), s);
        });
        const mergedSubjects = [];
        const seenIds = new Set();
        for (const rs of remoteDoc.subjects.slice(0, 60)) {
          if (!rs || typeof rs !== 'object' || !rs.name) continue;
          const id = safeId(rs.id);
          if (seenIds.has(id)) continue;
          seenIds.add(id);
          const localMatch = localByKey.get(id) || localByKey.get('n:' + normalizeText(rs.name));
          if (localIsNewer && localMatch) {
            mergedSubjects.push(localMatch);
            needsPushBack = true;
            continue;
          }
          const hasRemoteStages = Array.isArray(rs.stages) && rs.stages.length > 0;
          const stages = makeDefaultStages();
          for (let i = 0; i < 4; i++) {
            const src = hasRemoteStages
              ? (rs.stages[i] || {})
              : ((localMatch && localMatch.stages && localMatch.stages[i]) || {});
            const cleanedStageItems = normalizeStageItems(src.items);
            if (Array.isArray(src.items) && cleanedStageItems.length < src.items.length) {
              needsPushBack = true;
            }
            stages[i] = {
              nota: Math.max(0, parseNumOrNull(src.nota) ?? 0),
              rec: Math.max(0, parseRecZeroDefault(src.rec)),
              faltas: parseNumOrNull(src.faltas),
              maxPoints: parseNumOrNull(src.maxPoints),
              items: cleanedStageItems
            };
          }
          mergedSubjects.push({
            id,
            name: String(rs.name || 'Disciplina').trim().slice(0, 140),
            meta: normalizeSubjectMeta(rs.meta || (localMatch ? localMatch.meta : {})),
            stages
          });
        }
        // Mantém matérias extras criadas apenas localmente e sinaliza push de volta
        for (const ls of (localState.subjects || [])) {
          const existsInMerged = mergedSubjects.some(ms => ms.id === ls.id || normalizeText(ms.name) === normalizeText(ls.name));
          if (!existsInMerged && mergedSubjects.length < 60) {
            mergedSubjects.push(ls);
            needsPushBack = true;
          }
        }
        if (mergedSubjects.length > 0) {
          localState.subjects = mergedSubjects;
        }
      } else if ((localState.subjects || []).length > 0) {
        needsPushBack = true;
      }

      // 2) Grade de Horários (preserva edição local offline mais recente sem perder aulas novas da nuvem)
      if (Array.isArray(remoteDoc.schedule) && remoteDoc.schedule.length > 0) {
        const normalizedSlots = remoteDoc.schedule.slice(0, 80).map(sc => normalizeScheduleSlot({
          id: sc.id,
          day: sc.day,
          start: sc.start,
          end: sc.end,
          subject: sc.subject || sc.subjectName || '',
          subjectId: sc.subjectId || '',
          room: sc.room || '',
          teacher: sc.teacher || '',
          classType: sc.classType || 'teorica',
          color: sc.color || 'teal',
          source: sc.source === 'suap' ? 'suap' : 'manual'
        })).filter(Boolean);
        if (localIsNewer && (localState.schedule || []).length > 0) {
          const localSigs = new Set(localState.schedule.map(s => `${s.day}|${s.start}|${s.end}|${normalizeText(s.subject)}`));
          for (const rs of normalizedSlots) {
            const sig = `${rs.day}|${rs.start}|${rs.end}|${normalizeText(rs.subject)}`;
            if (!localSigs.has(sig) && localState.schedule.length < 80) {
              localSigs.add(sig);
              localState.schedule.push(rs);
            }
          }
          localState.schedule = sortScheduleSlots(localState.schedule);
          needsPushBack = true;
        } else if (normalizedSlots.length > 0) {
          localState.schedule = sortScheduleSlots(normalizedSlots);
        }
      } else if ((localState.schedule || []).length > 0) {
        needsPushBack = true;
      }

      // 3) Tarefas & Entregas (Moodle + Provas/Extras com proteção de tarefas concluídas offline)
      if (Array.isArray(remoteDoc.tasks) && remoteDoc.tasks.length > 0) {
        const localTasksByKey = new Map();
        (localState.tasks || []).forEach(lt => {
          const k = lt.uidIcs ? 'ics:' + String(lt.uidIcs) : 'id:' + String(lt.id);
          localTasksByKey.set(k, lt);
        });
        const mergedTasks = [];
        const seenKeys = new Set();
        for (const rt of remoteDoc.tasks.slice(0, 200)) {
          if (!rt || typeof rt !== 'object') continue;
          const id = safeId(rt.id);
          const key = rt.uidIcs ? 'ics:' + String(rt.uidIcs) : 'id:' + id;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          const localTask = localTasksByKey.get(key);
          if (localIsNewer && localTask) {
            mergedTasks.push(localTask);
            needsPushBack = true;
            continue;
          }
          mergedTasks.push({
            id,
            uidIcs: String(rt.uidIcs || ''),
            title: String(rt.title || 'Tarefa').trim().slice(0, 160),
            source: rt.source === 'moodle' ? 'moodle' : 'extra',
            category: String(rt.category || (rt.source === 'moodle' ? 'Moodle' : 'Prova Presencial')),
            subjectId: String(rt.subjectId || (localTask ? localTask.subjectId : '') || ''),
            dueDate: String(rt.dueDate || rt.date || addDaysISO(3)),
            priority: ['alta', 'media', 'baixa'].includes(rt.priority) ? rt.priority : 'media',
            status: ['todo', 'doing', 'done'].includes(rt.status) ? rt.status : 'todo',
            description: String(rt.description || ''),
            subtasks: Array.isArray(localTask?.subtasks) ? localTask.subtasks : []
          });
        }
        // Preserva tarefas locais ainda não enviadas
        for (const lt of (localState.tasks || [])) {
          const key = lt.uidIcs ? 'ics:' + String(lt.uidIcs) : 'id:' + String(lt.id);
          if (!seenKeys.has(key) && mergedTasks.length < 200) {
            seenKeys.add(key);
            mergedTasks.push(lt);
            needsPushBack = true;
          }
        }
        localState.tasks = mergedTasks;
      } else if ((localState.tasks || []).length > 0) {
        needsPushBack = true;
      }

      // 4) Caderno / Anotações por Disciplina
      if (Array.isArray(remoteDoc.notes) && remoteDoc.notes.length > 0) {
        localState.subjectNotes = localState.subjectNotes || {};
        for (const n of remoteDoc.notes.slice(0, 150)) {
          if (!n || !n.id) continue;
          const localNote = localState.subjectNotes[n.id];
          const remoteTs = Date.parse(n.updatedAt || '') || 0;
          const localTs = Date.parse((localNote && localNote.updatedAt) || '') || 0;
          if (!localNote || remoteTs >= localTs) {
            localState.subjectNotes[n.id] = {
              text: String(n.text || ''),
              links: Array.isArray(n.links)
                ? n.links.map(l => {
                    const linkTitle = String(l.title || l.label || l.url || 'Link').trim().slice(0, 100);
                    return { id: safeId(l.id || uid()), title: linkTitle, label: linkTitle, url: String(l.url || '').trim() };
                  }).filter(l => /^https?:\/\//i.test(l.url))
                : [],
              updatedAt: String(n.updatedAt || new Date().toISOString()),
            };
          } else {
            needsPushBack = true;
          }
        }
      } else if (localState.subjectNotes && Object.keys(localState.subjectNotes).length > 0) {
        needsPushBack = true;
      }

      // 5) Certificados Even3
      if (Array.isArray(remoteDoc.certificates) && remoteDoc.certificates.length > 0) {
        const existingKeys = new Set((localState.even3Certificates || []).map(c => c.code || c.title));
        const merged = [...(localState.even3Certificates || [])];
        for (const c of remoteDoc.certificates.slice(0, 200)) {
          const key = c.code || c.title;
          if (!key || existingKeys.has(key)) continue;
          existingKeys.add(key);
          merged.push({ ...c, id: c.id || uid() });
        }
        localState.even3Certificates = normalizeEven3Certificates(merged);
      } else if ((localState.even3Certificates || []).length > 0) {
        needsPushBack = true;
      }

      // 6) Flashcards de Estudo Ativo
      if (Array.isArray(remoteDoc.flashcards) && remoteDoc.flashcards.length > 0) {
        const existingFronts = new Set((localState.flashcards || []).map(f => normalizeText(f.front)));
        const mergedCards = [...(localState.flashcards || [])];
        for (const rf of remoteDoc.flashcards.slice(0, 200)) {
          if (!rf || !rf.front || !rf.back) continue;
          const nf = normalizeText(rf.front);
          if (existingFronts.has(nf)) continue;
          existingFronts.add(nf);
          mergedCards.push(rf);
        }
        localState.flashcards = normalizeFlashcards(mergedCards);
      } else if ((localState.flashcards || []).length > 0) {
        needsPushBack = true;
      }

      const afterFp = computeWorkspaceSyncFingerprint(localState);
      return { changed: afterFp !== beforeFp, needsPushBack };
    }

    function updateCloudSyncAuthUI(user) {
      const signedIn = Boolean(user && user.uid);
      const email = signedIn ? String(user.email || 'Conectado') : '';
      const autoOn = state.cloudAutoSync !== false;

      const badge = document.getElementById('cloud-sync-badge');
      const chkAuto = document.getElementById('cloud-auto-sync-chk');
      const btnLogin = document.getElementById('cloud-sync-login-btn');
      const btnNow = document.getElementById('cloud-sync-now-btn');
      const btnRestore = document.getElementById('cloud-sync-restore-btn');
      const btnDelete = document.getElementById('cloud-sync-delete-btn');
      const btnLogout = document.getElementById('cloud-sync-logout-btn');

      if (badge) {
        badge.textContent = signedIn ? email : 'Desconectado';
        badge.className = 'text-[10px] font-mono ' + (signedIn ? 'text-emerald-500 font-bold' : 'text-muted');
      }
      if (chkAuto) chkAuto.checked = autoOn;
      if (btnLogin) btnLogin.classList.toggle('hidden', signedIn);
      if (btnNow) btnNow.classList.toggle('hidden', !signedIn);
      if (btnRestore) btnRestore.classList.toggle('hidden', !signedIn);
      if (btnDelete) btnDelete.classList.toggle('hidden', !signedIn);
      if (btnLogout) btnLogout.classList.toggle('hidden', !signedIn);

      // Espelha também no modal Conectar
      const cDot = document.getElementById('conn-google-sync-dot');
      const cBadge = document.getElementById('conn-google-sync-badge');
      const cLogin = document.getElementById('conn-google-login-btn');
      const cNow = document.getElementById('conn-google-sync-now-btn');
      const cDelete = document.getElementById('conn-google-delete-btn');
      const cLogout = document.getElementById('conn-google-logout-btn');
      if (cDot) cDot.className = 'w-2 h-2 rounded-full ' + (signedIn ? 'bg-emerald-500' : 'bg-slate-400');
      if (cBadge) {
        cBadge.textContent = signedIn ? email : 'Desconectado';
        cBadge.className = 'text-[10px] font-mono ' + (signedIn ? 'text-emerald-500 font-bold' : 'text-muted');
      }
      if (cLogin) cLogin.classList.toggle('hidden', signedIn);
      if (cNow) cNow.classList.toggle('hidden', !signedIn);
      if (cDelete) cDelete.classList.toggle('hidden', !signedIn);
      if (cLogout) cLogout.classList.toggle('hidden', !signedIn);
    }

    function setCloudSyncStatusUI(message, tone) {
      const cls = 'text-[11px] font-semibold ' + (tone === 'error' ? 'text-rose-400' : tone === 'success' ? 'text-emerald-500' : 'text-muted');
      for (const id of ['cloud-sync-status', 'conn-google-sync-status']) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (message) {
          el.textContent = message;
          el.className = cls;
          el.classList.remove('hidden');
        } else {
          el.classList.add('hidden');
        }
      }
    }

    function stopWorkspaceRealtimeListener() {
      if (workspaceSnapshotUnsub) {
        try { workspaceSnapshotUnsub(); } catch (e) {}
        workspaceSnapshotUnsub = null;
      }
      if (autoCloudSyncTimer) {
        clearTimeout(autoCloudSyncTimer);
        autoCloudSyncTimer = null;
      }
      activeCloudUserUid = '';
    }

    async function startWorkspaceRealtimeListener(user) {
      if (!user || !user.uid) return;
      if (activeCloudUserUid === user.uid && workspaceSnapshotUnsub) return;
      stopWorkspaceRealtimeListener();
      activeCloudUserUid = user.uid;

      try {
        const { db, fsLib } = await ensureFirebaseFirestore();
        const docPath = `users/${user.uid}/sync/workspace`;
        const ref = fsLib.doc(db, 'users', user.uid, 'sync', 'workspace');
        workspaceSnapshotUnsub = fsLib.onSnapshot(
          ref,
          (snap) => {
            if (!snap || snap.metadata?.hasPendingWrites) return;
            if (!snap.exists()) {
              if (state.cloudAutoSync !== false && hasMeaningfulWorkspaceData(state)) {
                scheduleAutoCloudWorkspaceSync(400);
              } else {
                setCloudSyncStatusUI(`Conectado (${user.email}) · Pronto para sincronizar celular e PC.`, 'success');
              }
              return;
            }
            const data = snap.data() || {};
            const { changed, needsPushBack } = mergeRemoteWorkspaceIntoState(state, data);
            if (changed) {
              suppressCloudAutoPush = true;
              try {
                saveState();
                renderAll();
                updateOptionsMenuMeta();
              } finally {
                suppressCloudAutoPush = false;
              }
            }
            lastSyncedWorkspaceFingerprint = computeWorkspaceSyncFingerprint(state);
            const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            setCloudSyncStatusUI(`Sincronizado automaticamente (${user.email}) às ${nowStr}.`, 'success');
            if (needsPushBack && state.cloudAutoSync !== false) {
              scheduleAutoCloudWorkspaceSync(1200);
            }
          },
          (err) => {
            try { handleFirestoreError(err, FIRESTORE_OP.GET, docPath); } catch (e) {}
            const msg = String((err && err.message) || '');
            if (msg.includes('Quota exceeded')) {
              setCloudSyncStatusUI('Limite diário gratuito do Firestore atingido. O limite renova amanhã.', 'error');
            }
          }
        );
      } catch (err) {
        activeCloudUserUid = '';
      }
    }

    function handleFirebaseAuthStateChanged(user) {
      updateCloudSyncAuthUI(user);
      if (user && user.uid) {
        startWorkspaceRealtimeListener(user);
        syncPushSettingsToFirestoreIfSignedIn();
      } else {
        stopWorkspaceRealtimeListener();
        lastSyncedWorkspaceFingerprint = '';
        setCloudSyncStatusUI('', 'info');
      }
    }

    function scheduleAutoCloudWorkspaceSync(delayMs = 2200) {
      if (suppressCloudAutoPush) return;
      if (state.cloudAutoSync === false) return;
      if (!firebaseAuth || !firebaseAuth.currentUser) return;
      const curFp = computeWorkspaceSyncFingerprint(state);
      if (curFp === lastSyncedWorkspaceFingerprint) return;
      if (autoCloudSyncTimer) clearTimeout(autoCloudSyncTimer);
      autoCloudSyncTimer = setTimeout(() => {
        autoCloudSyncTimer = null;
        if (!firebaseAuth || !firebaseAuth.currentUser || state.cloudAutoSync === false) return;
        const nextFp = computeWorkspaceSyncFingerprint(state);
        if (nextFp === lastSyncedWorkspaceFingerprint) return;
        syncWorkspaceToFirestore({ silent: true });
      }, delayMs);
    }

    function toggleCloudAutoSync(enabled) {
      state.cloudAutoSync = Boolean(enabled);
      saveState();
      if (state.cloudAutoSync && firebaseAuth && firebaseAuth.currentUser) {
        scheduleAutoCloudWorkspaceSync(400);
        showToast('Sincronização automática ativada.', 'success');
      } else if (!state.cloudAutoSync) {
        if (autoCloudSyncTimer) {
          clearTimeout(autoCloudSyncTimer);
          autoCloudSyncTimer = null;
        }
        showToast('Sincronização automática pausada. Você ainda pode sincronizar manualmente.', 'info');
      }
    }

    async function signInGoogleForCloudSync() {
      try {
        setCloudSyncStatusUI('Abrindo login Google...', 'info');
        const { user } = await ensureAuthenticatedUserForFirestore();
        SafeStorage.set(CLOUD_SYNC_OPTIN_KEY, '1');
        state.cloudAutoSync = true;
        suppressCloudAutoPush = true;
        try { saveState(); } finally { suppressCloudAutoPush = false; }
        updateCloudSyncAuthUI(user);
        await startWorkspaceRealtimeListener(user);
        showToast(`Conectado como ${user.email}. Celular e PC sincronizados automaticamente!`, 'success');
      } catch (err) {
        const msg = String((err && err.message) || '');
        const friendly = msg.includes('popup-closed-by-user')
          ? 'Login Google cancelado.'
          : msg.includes('unauthorized-domain')
            ? 'Use o endereço oficial do app para entrar com sua conta Google.'
            : 'Não foi possível entrar com sua conta Google agora.';
        setCloudSyncStatusUI(friendly, 'error');
        showToast(friendly, 'error');
      }
    }

    async function signOutGoogleCloudSync() {
      try {
        stopWorkspaceRealtimeListener();
        SafeStorage.set(CLOUD_SYNC_OPTIN_KEY, '');
        try { window.localStorage.removeItem(CLOUD_SYNC_OPTIN_KEY); } catch (e) {}
        if (firebaseAuth && firebaseAuthLib) {
          await firebaseAuthLib.signOut(firebaseAuth);
        }
        updateCloudSyncAuthUI(null);
        setCloudSyncStatusUI('Conta desconectada. Seus dados continuam salvos neste aparelho.', 'info');
        showToast('Conta Google desconectada.', 'info');
      } catch (err) {
        showToast('Não foi possível sair da conta Google agora.', 'error');
      }
    }

    async function deleteCloudBackupFromFirestore() {
      const ok = await openConfirmDialog(
        'Apagar dados da nuvem',
        'Isso excluirá permanentemente o backup sincronizado na nuvem (boletim, horários, tarefas, caderno e preferências de push) da sua conta Google e desconectará o sync. Os dados locais deste aparelho serão mantidos. Deseja continuar?'
      );
      if (!ok) return;
      if (cloudSyncBusy) return;
      cloudSyncBusy = true;
      setCloudSyncStatusUI('Apagando dados da nuvem...', 'info');
      try {
        stopWorkspaceRealtimeListener();
        const { db, fsLib, user } = await ensureAuthenticatedUserForFirestore();
        const wsRef = fsLib.doc(db, 'users', user.uid, 'sync', 'workspace');
        const pushRef = fsLib.doc(db, 'users', user.uid, 'push', 'settings');
        await Promise.all([
          fsLib.deleteDoc(wsRef).catch(() => {}),
          fsLib.deleteDoc(pushRef).catch(() => {})
        ]);
        SafeStorage.set(CLOUD_SYNC_OPTIN_KEY, '');
        try { window.localStorage.removeItem(CLOUD_SYNC_OPTIN_KEY); } catch (e) {}
        if (firebaseAuth && firebaseAuthLib) {
          await firebaseAuthLib.signOut(firebaseAuth).catch(() => {});
        }
        lastSyncedWorkspaceFingerprint = '';
        updateCloudSyncAuthUI(null);
        setCloudSyncStatusUI('Dados na nuvem apagados e conta desconectada.', 'info');
        showToast('Seus dados na nuvem foram apagados com sucesso.', 'success');
      } catch (err) {
        setCloudSyncStatusUI('Não foi possível apagar os dados da nuvem agora.', 'error');
        showToast('Erro ao apagar dados da nuvem. Verifique sua conexão e login Google.', 'error');
      } finally {
        cloudSyncBusy = false;
      }
    }

    async function ensureAuthenticatedUserForFirestore() {
      const { db, fsLib, auth, authLib } = await ensureFirebaseFirestore();
      if (auth.currentUser) return { db, fsLib, user: auth.currentUser };
      const provider = new authLib.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const res = await authLib.signInWithPopup(auth, provider);
      return { db, fsLib, user: res.user };
    }

    function buildFirestoreWorkspacePayload(ownerUid, fsLib, existingCreatedAt) {
      const p = state.studentProfile || {};
      const notesArr = Object.entries(state.subjectNotes || {}).slice(0, 150).map(([key, entry]) => ({
        id: String(key || 'geral').slice(0, 64),
        title: String(key === 'geral' ? 'Geral' : ((state.subjects.find(s => s.id === key) || {}).name || key)).slice(0, 100),
        text: String((entry && entry.text) || '').slice(0, 2000),
        links: Array.isArray(entry && entry.links)
          ? entry.links.slice(0, 20).map(l => {
              const linkTitle = String(l.title || l.label || '').trim().slice(0, 100);
              return { id: String(l.id || '').slice(0, 64), title: linkTitle, label: linkTitle, url: String(l.url || '').slice(0, 400) };
            })
          : [],
        updatedAt: String((entry && entry.updatedAt) || '').slice(0, 40),
      }));
      const tasksArr = (Array.isArray(state.tasks) ? state.tasks : []).slice(0, 200).map(t => ({
        id: String(t.id || uid()).slice(0, 64),
        uidIcs: String(t.uidIcs || '').slice(0, 120),
        title: String(t.title || '').slice(0, 160),
        category: String(t.category || (t.source === 'moodle' ? 'Moodle' : 'Prova Presencial')).slice(0, 60),
        subjectId: String(t.subjectId || '').slice(0, 64),
        dueDate: String(t.dueDate || t.date || '').slice(0, 32),
        priority: String(t.priority || 'media').slice(0, 16),
        status: String(t.status || 'todo').slice(0, 32),
        source: String(t.source || 'extra').slice(0, 32),
        description: String(t.description || '').slice(0, 400),
      }));
      const certsArr = (Array.isArray(state.even3Certificates) ? state.even3Certificates : []).slice(0, 200).map(c => ({
        id: String(c.id || '').slice(0, 64),
        title: String(c.title || '').slice(0, 160),
        category: String(c.category || 'Evento / Even3').slice(0, 60),
        event: String(c.event || '').slice(0, 160),
        hours: Number(c.hours) || 0,
        code: String(c.code || '').slice(0, 80),
        url: String(c.url || '').slice(0, 400),
        date: String(c.date || c.dateISO || '').slice(0, 32),
        dateISO: String(c.dateISO || '').slice(0, 16),
        status: String(c.status || 'pending').slice(0, 20),
      }));
      const flashcardsArr = (Array.isArray(state.flashcards) ? state.flashcards : []).slice(0, 200).map(f => ({
        id: String(f.id || '').slice(0, 64),
        subjectKey: String(f.subjectKey || 'geral').slice(0, 64),
        front: String(f.front || '').slice(0, 260),
        back: String(f.back || '').slice(0, 600),
        hits: Math.max(0, Number(f.hits) || 0),
        reviews: Math.max(0, Number(f.reviews) || 0),
        lastReviewedAt: String(f.lastReviewedAt || '').slice(0, 40),
      }));
      const subjectsArr = (Array.isArray(state.subjects) ? state.subjects : []).slice(0, 60).map(s => ({
        id: String(s.id || '').slice(0, 64),
        name: String(s.name || '').slice(0, 140),
        meta: normalizeSubjectMeta(s.meta),
        stages: (Array.isArray(s.stages) ? s.stages : makeDefaultStages()).slice(0, 4).map(st => ({
          nota: Math.max(0, Number(st?.nota) || 0),
          rec: Math.max(0, Number(st?.rec) || 0),
          faltas: parseNumOrNull(st?.faltas),
          maxPoints: parseNumOrNull(st?.maxPoints),
          items: normalizeStageItems(st?.items).slice(0, 20)
        })),
      }));
      const scheduleArr = (Array.isArray(state.schedule) ? state.schedule : []).slice(0, 80).map(sc => ({
        id: String(sc.id || '').slice(0, 64),
        day: Number(sc.day) || 1,
        start: String(sc.start || '').slice(0, 16),
        end: String(sc.end || '').slice(0, 16),
        subject: String(sc.subject || sc.subjectName || '').slice(0, 120),
        subjectId: String(sc.subjectId || '').slice(0, 64),
        room: String(sc.room || '').slice(0, 60),
        teacher: String(sc.teacher || '').slice(0, 100),
        classType: String(sc.classType || 'teorica').slice(0, 16),
        color: String(sc.color || 'teal').slice(0, 16),
        source: String(sc.source || 'manual').slice(0, 16),
      }));

      return {
        ownerId: String(ownerUid).slice(0, 128),
        schemaVersion: 1,
        campus: String(p.campus || 'IFMG').slice(0, 120),
        studentName: String(p.nomeUsual || '').slice(0, 120),
        course: String(p.curso || '').slice(0, 140),
        subjectsCount: subjectsArr.length,
        notes: notesArr,
        tasks: tasksArr,
        certificates: certsArr,
        flashcards: flashcardsArr,
        subjects: subjectsArr,
        schedule: scheduleArr,
        clientUpdatedAt: String(state.workspaceUpdatedAt || new Date().toISOString()).slice(0, 40),
        createdAt: existingCreatedAt || fsLib.serverTimestamp(),
        updatedAt: fsLib.serverTimestamp(),
      };
    }

    async function syncWorkspaceToFirestore({ silent = false } = {}) {
      if (cloudSyncBusy) return;
      cloudSyncBusy = true;
      if (!silent) setCloudSyncStatusUI('Sincronizando com a nuvem...', 'info');
      let docPath = '';
      try {
        const { db, fsLib, user } = await ensureAuthenticatedUserForFirestore();
        docPath = `users/${user.uid}/sync/workspace`;
        const ref = fsLib.doc(db, 'users', user.uid, 'sync', 'workspace');
        let existingSnap = null;
        try {
          existingSnap = await fsLib.getDoc(ref);
        } catch (readErr) {
          handleFirestoreError(readErr, FIRESTORE_OP.GET, docPath);
        }
        const existingCreatedAt = existingSnap && existingSnap.exists() ? existingSnap.data().createdAt : null;
        const payload = buildFirestoreWorkspacePayload(user.uid, fsLib, existingCreatedAt);
        try {
          if (existingSnap && existingSnap.exists()) {
            await fsLib.updateDoc(ref, payload);
          } else {
            await fsLib.setDoc(ref, payload);
          }
        } catch (writeErr) {
          handleFirestoreError(writeErr, existingSnap && existingSnap.exists() ? FIRESTORE_OP.UPDATE : FIRESTORE_OP.CREATE, docPath);
        }
        lastSyncedWorkspaceFingerprint = computeWorkspaceSyncFingerprint(state);
        state.lastBackupAt = new Date().toISOString();
        state.editsSinceBackup = 0;
        SafeStorage.set(STORAGE_KEY, JSON.stringify(state));
        const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        setCloudSyncStatusUI(`Sincronizado (${user.email}) às ${nowStr}.`, 'success');
        if (!silent) showToast('Celular e PC sincronizados na sua conta Google!', 'success');
      } catch (err) {
        const msg = String((err && err.message) || '');
        const friendly = msg.includes('Quota exceeded')
          ? 'Limite diário gratuito do Firestore atingido. O limite renova amanhã.'
          : msg.includes('unauthorized-domain')
            ? 'Use o endereço oficial do app para sincronizar com sua conta Google.'
            : 'Não foi possível sincronizar agora. Verifique seu login Google.';
        setCloudSyncStatusUI(friendly, 'error');
        if (!silent) showToast(friendly, 'error');
      } finally {
        cloudSyncBusy = false;
      }
    }

    async function restoreWorkspaceFromFirestore() {
      if (cloudSyncBusy) return;
      cloudSyncBusy = true;
      setCloudSyncStatusUI('Buscando dados na nuvem...', 'info');
      let docPath = '';
      try {
        const { db, fsLib, user } = await ensureAuthenticatedUserForFirestore();
        docPath = `users/${user.uid}/sync/workspace`;
        const ref = fsLib.doc(db, 'users', user.uid, 'sync', 'workspace');
        let snap = null;
        try {
          snap = await fsLib.getDoc(ref);
        } catch (readErr) {
          handleFirestoreError(readErr, FIRESTORE_OP.GET, docPath);
        }
        if (!snap || !snap.exists()) {
          setCloudSyncStatusUI('Nenhum backup salvo na nuvem para esta conta ainda.', 'info');
          showToast('Nenhum dado salvo na nuvem encontrado ainda.', 'info');
          return;
        }
        const d = snap.data() || {};
        mergeRemoteWorkspaceIntoState(state, d);
        suppressCloudAutoPush = true;
        try {
          saveState();
          renderAll();
          updateOptionsMenuMeta();
        } finally {
          suppressCloudAutoPush = false;
        }
        lastSyncedWorkspaceFingerprint = computeWorkspaceSyncFingerprint(state);
        setCloudSyncStatusUI(`Dados restaurados de ${user.email}.`, 'success');
        showToast('Dados sincronizados da nuvem com sucesso!', 'success');
      } catch (err) {
        const friendly = 'Não foi possível restaurar da nuvem agora.';
        setCloudSyncStatusUI(friendly, 'error');
        showToast(friendly, 'error');
      } finally {
        cloudSyncBusy = false;
      }
    }

    /* ================= BIBLIOTECA PRÓPRIA DE VÍDEOS (SEM DRIVE — LINKS + OFFLINE NO APP) ================= */
    const STUDY_VIDEOS_DB_NAME = 'radar_estudante_videos_v1';
    const STUDY_VIDEOS_STORE = 'study_videos';
    const STUDY_VIDEO_MAX_BYTES = 80 * 1024 * 1024; // 80 MB por vídeo offline
    let studyOfflineVideosMeta = [];
    let studyOfflineVideosLoaded = false;

    function openStudyVideosDb() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('Armazenamento offline de vídeos indisponível neste navegador.'));
          return;
        }
        const req = indexedDB.open(STUDY_VIDEOS_DB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STUDY_VIDEOS_STORE)) {
            const store = db.createObjectStore(STUDY_VIDEOS_STORE, { keyPath: 'id' });
            store.createIndex('subjectKey', 'subjectKey', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Erro ao abrir biblioteca local de vídeos.'));
      });
    }

    function revokeActiveVideoPlayerUrl() {
      if (activeStudyVideoPlayer && activeStudyVideoPlayer.kind === 'offline' && activeStudyVideoPlayer.src) {
        try { URL.revokeObjectURL(activeStudyVideoPlayer.src); } catch (e) {}
      }
    }

    function closeStudyVideoPlayer() {
      revokeActiveVideoPlayerUrl();
      activeStudyVideoPlayer = null;
      if (state.activeTab === 'options' && activeToolPanel === 'study-ai' && studyAiSubTab === 'videos') {
        renderActiveToolPanel();
      }
    }

    function extractYoutubeVideoId(url) {
      try {
        const u = new URL(url);
        const host = u.hostname.replace(/^www\./i, '').toLowerCase();
        if (host === 'youtu.be') {
          const id = u.pathname.replace(/^\/+/, '').split('/')[0];
          return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
        }
        if (host === 'youtube.com' || host === 'm.youtube.com') {
          const v = u.searchParams.get('v');
          if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
          const m = u.pathname.match(/^\/(embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
          if (m) return m[2];
        }
      } catch (e) {}
      return '';
    }

    function getVideoLinkBadge(url) {
      const s = String(url || '').toLowerCase();
      if (/youtube\.com|youtu\.be/.test(s)) return 'YOUTUBE';
      if (/vimeo\.com/.test(s)) return 'VIMEO';
      if (/khanacademy\.org/.test(s)) return 'KHAN';
      if (/univesp|coursera|edx|udemy|alura/.test(s)) return 'AULA';
      return 'VÍDEO';
    }

    function isLikelyVideoUrl(url) {
      const s = String(url || '').toLowerCase();
      return /youtube\.com|youtu\.be|vimeo\.com|khanacademy\.org|dailymotion\.com|loom\.com|twitch\.tv|\.(mp4|webm|mov|m4v)(\?|$)/i.test(s);
    }

    function getStudyVideoSubjectName(subjectKey) {
      if (!subjectKey || subjectKey === 'geral') return 'Geral';
      const found = (state.subjects || []).find(s => s.id === subjectKey);
      return found ? found.name : 'Geral';
    }

    async function loadStudyVideosIndex() {
      try {
        const db = await openStudyVideosDb();
        const items = await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_VIDEOS_STORE, 'readonly');
          const req = tx.objectStore(STUDY_VIDEOS_STORE).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error);
        });
        db.close();
        studyOfflineVideosMeta = items.map(it => ({
          id: it.id,
          subjectKey: it.subjectKey || 'geral',
          title: it.title || it.name || 'Vídeo offline',
          name: it.name || 'video.mp4',
          mimeType: it.mimeType || 'video/mp4',
          size: Number(it.size) || 0,
          watched: Boolean(it.watched),
          createdAt: it.createdAt || '',
        })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        studyOfflineVideosLoaded = true;
        if (state.activeTab === 'options' && activeToolPanel === 'study-ai') {
          renderActiveToolPanel();
        }
      } catch (e) {
        studyOfflineVideosLoaded = true;
      }
    }

    async function handleOfflineVideoUpload(input) {
      const files = input && input.files ? Array.from(input.files) : [];
      if (!files.length) return;
      const targetSubject = (studyVideosSubject && studyVideosSubject !== 'all') ? studyVideosSubject : 'geral';
      let saved = 0;
      let skippedTooLarge = 0;
      let skippedInvalid = 0;
      try {
        const db = await openStudyVideosDb();
        for (const f of files) {
          const isVideo = String(f.type || '').startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(f.name || '');
          if (!isVideo) {
            skippedInvalid++;
            continue;
          }
          if (f.size > STUDY_VIDEO_MAX_BYTES) {
            skippedTooLarge++;
            continue;
          }
          const cleanTitle = String(f.name || 'Vídeo offline').replace(/\.[^.]+$/, '').slice(0, 120) || 'Vídeo offline';
          const record = {
            id: 'vid_' + uid(),
            subjectKey: targetSubject,
            title: cleanTitle,
            name: String(f.name || 'video.mp4').slice(0, 140),
            mimeType: f.type || 'video/mp4',
            size: f.size || 0,
            watched: false,
            createdAt: new Date().toISOString(),
            blob: f,
          };
          await new Promise((resolve, reject) => {
            const tx = db.transaction(STUDY_VIDEOS_STORE, 'readwrite');
            tx.objectStore(STUDY_VIDEOS_STORE).put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
          saved++;
        }
        db.close();
        await loadStudyVideosIndex();
        if (saved > 0) {
          showToast(saved === 1 ? 'Vídeo salvo offline no app!' : `${saved} vídeos salvos offline no app!`, 'success');
        }
        if (skippedTooLarge > 0) {
          showToast(`${skippedTooLarge} vídeo(s) excedem o limite de 80 MB por arquivo.`, 'error');
        }
        if (skippedInvalid > 0) {
          showToast(`${skippedInvalid} arquivo(s) ignorado(s): selecione vídeos (MP4, WebM, MOV).`, 'error');
        }
      } catch (err) {
        showToast((err && err.message) || 'Não foi possível salvar o vídeo offline no aparelho.', 'error');
      } finally {
        if (input) input.value = '';
      }
    }

    async function playOfflineStudyVideo(videoId) {
      try {
        const db = await openStudyVideosDb();
        const rec = await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_VIDEOS_STORE, 'readonly');
          const req = tx.objectStore(STUDY_VIDEOS_STORE).get(videoId);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        db.close();
        if (!rec || !rec.blob) {
          showToast('Vídeo offline não encontrado no armazenamento local.', 'error');
          return;
        }
        revokeActiveVideoPlayerUrl();
        const url = URL.createObjectURL(rec.blob);
        activeStudyVideoPlayer = {
          id: rec.id,
          kind: 'offline',
          title: rec.title || rec.name || 'Vídeo offline',
          src: url,
          badge: 'OFFLINE',
        };
        renderActiveToolPanel();
      } catch (err) {
        showToast('Não foi possível reproduzir o vídeo offline.', 'error');
      }
    }

    function playYoutubeSavedVideo(videoId) {
      const list = Array.isArray(state.savedVideos) ? state.savedVideos : [];
      const item = list.find(v => v.id === videoId);
      if (!item) return;
      const ytId = extractYoutubeVideoId(item.url);
      if (!ytId) return;
      revokeActiveVideoPlayerUrl();
      activeStudyVideoPlayer = {
        id: item.id,
        kind: 'youtube',
        title: item.title || 'Videoaula',
        src: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
        watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
        badge: 'YOUTUBE',
      };
      renderActiveToolPanel();
    }

    async function downloadOfflineStudyVideo(videoId) {
      try {
        const db = await openStudyVideosDb();
        const rec = await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_VIDEOS_STORE, 'readonly');
          const req = tx.objectStore(STUDY_VIDEOS_STORE).get(videoId);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        db.close();
        if (!rec || !rec.blob) {
          showToast('Vídeo não encontrado.', 'error');
          return;
        }
        const url = URL.createObjectURL(rec.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = rec.name || 'video.mp4';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      } catch (err) {
        showToast('Erro ao baixar vídeo offline.', 'error');
      }
    }

    async function toggleOfflineVideoWatched(videoId) {
      try {
        const db = await openStudyVideosDb();
        const rec = await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_VIDEOS_STORE, 'readonly');
          const req = tx.objectStore(STUDY_VIDEOS_STORE).get(videoId);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        if (rec) {
          rec.watched = !rec.watched;
          await new Promise((resolve, reject) => {
            const tx = db.transaction(STUDY_VIDEOS_STORE, 'readwrite');
            tx.objectStore(STUDY_VIDEOS_STORE).put(rec);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        }
        db.close();
        await loadStudyVideosIndex();
      } catch (e) {}
    }

    async function removeOfflineStudyVideo(videoId) {
      try {
        if (activeStudyVideoPlayer && activeStudyVideoPlayer.id === videoId) {
          revokeActiveVideoPlayerUrl();
          activeStudyVideoPlayer = null;
        }
        const db = await openStudyVideosDb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STUDY_VIDEOS_STORE, 'readwrite');
          tx.objectStore(STUDY_VIDEOS_STORE).delete(videoId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        await loadStudyVideosIndex();
        showToast('Vídeo offline removido do app.', 'info');
      } catch (err) {
        showToast('Não foi possível remover o vídeo.', 'error');
      }
    }

    async function clearAllStudyVideosVault() {
      revokeActiveVideoPlayerUrl();
      activeStudyVideoPlayer = null;
      studyOfflineVideosMeta = [];
      try {
        const db = await openStudyVideosDb();
        await new Promise((resolve) => {
          const tx = db.transaction(STUDY_VIDEOS_STORE, 'readwrite');
          tx.objectStore(STUDY_VIDEOS_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
        db.close();
      } catch (e) {}
    }

    function saveVideoLinkItem(title, url, subjectKey) {
      const cleanUrl = normalizeSafeExternalUrl(url);
      if (!cleanUrl) {
        showToast('Informe um link válido começando com https://', 'error');
        return false;
      }
      state.savedVideos = Array.isArray(state.savedVideos) ? state.savedVideos : [];
      if (state.savedVideos.some(v => v.url === cleanUrl)) {
        showToast('Este vídeo já está salvo em Meus Vídeos.', 'info');
        return true;
      }
      const fallbackTitle = (() => {
        try { return new URL(cleanUrl).hostname.replace(/^www\./i, ''); } catch (e) { return 'Vídeo salvo'; }
      })();
      state.savedVideos.unshift({
        id: 'vlink_' + uid(),
        title: String(title || fallbackTitle).trim().slice(0, 140) || 'Vídeo salvo',
        url: cleanUrl.slice(0, 1200),
        subjectKey: (subjectKey && subjectKey !== 'all') ? subjectKey : 'geral',
        watched: false,
        createdAt: new Date().toISOString(),
      });
      saveState();
      if (state.activeTab === 'options' && activeToolPanel === 'study-ai') {
        renderActiveToolPanel();
      }
      showToast('Vídeo salvo em Meus Vídeos!', 'success');
      return true;
    }

    function addManualVideoFromForm(ev) {
      if (ev) ev.preventDefault();
      const urlEl = document.getElementById('study-video-url-input');
      const titleEl = document.getElementById('study-video-title-input');
      const rawUrl = urlEl ? urlEl.value.trim() : '';
      const rawTitle = titleEl ? titleEl.value.trim() : '';
      if (!rawUrl) {
        showToast('Cole o link do vídeo (YouTube, Vimeo, Khan Academy, etc.).', 'error');
        return;
      }
      const safeUrl = normalizeSafeExternalUrl(rawUrl);
      if (!safeUrl) {
        showToast('Informe um link válido começando com https://', 'error');
        return;
      }
      const targetSubject = (studyVideosSubject && studyVideosSubject !== 'all') ? studyVideosSubject : 'geral';
      if (saveVideoLinkItem(rawTitle, safeUrl, targetSubject)) {
        if (urlEl) urlEl.value = '';
        if (titleEl) titleEl.value = '';
      }
    }

    function toggleSavedVideoWatched(videoId) {
      state.savedVideos = Array.isArray(state.savedVideos) ? state.savedVideos : [];
      const item = state.savedVideos.find(v => v.id === videoId);
      if (!item) return;
      item.watched = !item.watched;
      saveState();
      renderActiveToolPanel();
    }

    function removeSavedVideo(videoId) {
      if (activeStudyVideoPlayer && activeStudyVideoPlayer.id === videoId) {
        revokeActiveVideoPlayerUrl();
        activeStudyVideoPlayer = null;
      }
      state.savedVideos = (Array.isArray(state.savedVideos) ? state.savedVideos : []).filter(v => v.id !== videoId);
      saveState();
      renderActiveToolPanel();
      showToast('Vídeo removido.', 'info');
    }

    function setStudyVideosFilter(f) {
      studyVideosFilter = ['all', 'unwatched', 'watched'].includes(f) ? f : 'all';
      renderActiveToolPanel();
    }

    function setStudyVideosSubject(subj) {
      studyVideosSubject = subj || 'all';
      renderActiveToolPanel();
    }

    /* ================= CENTRAL DE ESTUDOS & IA (TUTOR, OCR/PDF, BOOKS, YOUTUBE/PESQUISA, POMODORO) ================= */
    let studyAiLoadingStatus = '';
    let studyPomodoroTotalSec = 25 * 60;
    let studyPomodoroLeftSec = 25 * 60;
    let studyPomodoroRunning = false;
    let studyPomodoroModeLabel = 'Foco (25 min)';
    let studyPomodoroSubject = 'geral';
    let studyPomodoroTimerId = null;
    let studyPomodoroCyclesToday = Number(SafeStorage.get('radar_pomodoro_cycles_' + toLocalISO(new Date())) || 0) || 0;

    function playPomodoroBeep() {
      try {
        if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
      } catch (_) {}
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        [587.33, 783.99, 1046.5].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16);
          gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.16 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + idx * 0.16);
          osc.stop(ctx.currentTime + idx * 0.16 + 0.24);
        });
      } catch (_) {}
    }

    function updateStudyPomodoroDomOnly() {
      const disp = document.getElementById('study-pomodoro-clock');
      const bar = document.getElementById('study-pomodoro-progress');
      if (!disp) return false;
      const mins = String(Math.floor(studyPomodoroLeftSec / 60)).padStart(2, '0');
      const secs = String(studyPomodoroLeftSec % 60).padStart(2, '0');
      disp.textContent = `${mins}:${secs}`;
      if (bar && studyPomodoroTotalSec > 0) {
        const pct = Math.min(100, Math.max(0, Math.round(((studyPomodoroTotalSec - studyPomodoroLeftSec) / studyPomodoroTotalSec) * 100)));
        bar.style.width = `${pct}%`;
      }
      return true;
    }

    function toggleStudyPomodoroRunning() {
      if (studyPomodoroRunning) {
        studyPomodoroRunning = false;
        if (studyPomodoroTimerId) {
          clearInterval(studyPomodoroTimerId);
          studyPomodoroTimerId = null;
        }
        renderActiveToolPanel();
        return;
      }
      if (studyPomodoroLeftSec <= 0) {
        studyPomodoroLeftSec = studyPomodoroTotalSec;
      }
      studyPomodoroRunning = true;
      hapticTap(10);
      if (studyPomodoroTimerId) clearInterval(studyPomodoroTimerId);
      studyPomodoroTimerId = setInterval(() => {
        if (!studyPomodoroRunning) return;
        studyPomodoroLeftSec = Math.max(0, studyPomodoroLeftSec - 1);
        if (studyPomodoroLeftSec <= 0) {
          studyPomodoroRunning = false;
          clearInterval(studyPomodoroTimerId);
          studyPomodoroTimerId = null;
          if (studyPomodoroTotalSec >= 15 * 60) {
            studyPomodoroCyclesToday += 1;
            SafeStorage.set('radar_pomodoro_cycles_' + toLocalISO(new Date()), String(studyPomodoroCyclesToday));
          }
          playPomodoroBeep();
          const subjLabel = getStudyVideoSubjectName(studyPomodoroSubject);
          showToast(`Ciclo concluído (${studyPomodoroModeLabel} · ${subjLabel})!`, 'success');
          fireNativeDeviceNotification('Ciclo de estudo concluído!', `${studyPomodoroModeLabel} finalizado (${subjLabel}). Hora de respirar ou revisar.`, 'options');
          if (state.activeTab === 'options' && activeToolPanel === 'study-ai') renderActiveToolPanel();
          return;
        }
        if (state.activeTab === 'options' && activeToolPanel === 'study-ai' && studyAiSubTab === 'pomodoro') {
          if (!updateStudyPomodoroDomOnly()) renderActiveToolPanel();
        }
      }, 1000);
      renderActiveToolPanel();
    }

    function resetStudyPomodoro() {
      studyPomodoroRunning = false;
      if (studyPomodoroTimerId) {
        clearInterval(studyPomodoroTimerId);
        studyPomodoroTimerId = null;
      }
      studyPomodoroLeftSec = studyPomodoroTotalSec;
      hapticTap(8);
      renderActiveToolPanel();
    }

    function setStudyPomodoroPreset(mins, label) {
      studyPomodoroRunning = false;
      if (studyPomodoroTimerId) {
        clearInterval(studyPomodoroTimerId);
        studyPomodoroTimerId = null;
      }
      const m = Math.max(1, Number(mins) || 25);
      studyPomodoroTotalSec = m * 60;
      studyPomodoroLeftSec = m * 60;
      studyPomodoroModeLabel = String(label || `${m} min`);
      hapticTap(8);
      renderActiveToolPanel();
    }

    function setStudyPomodoroSubject(subjKey) {
      studyPomodoroSubject = subjKey || 'geral';
      renderActiveToolPanel();
    }

    function startStudyPomodoroForTopic(topicStr) {
      const clean = normalizeText(topicStr || '');
      if (clean) {
        const match = (state.subjects || []).find(s => {
          const sn = normalizeText(s.name);
          return sn && (sn.includes(clean) || clean.includes(sn));
        });
        if (match) studyPomodoroSubject = match.id;
      }
      setStudyPomodoroPreset(25, 'Foco (25 min)');
      studyAiSubTab = 'pomodoro';
      toggleStudyPomodoroRunning();
    }

    function openStudyVideosFromTopic(topicStr) {
      const q = String(topicStr || '').trim();
      if (!q) return;
      studySearchScope = 'youtube';
      studySearchQuery = q;
      studyAiSubTab = 'search';
      renderActiveToolPanel();
      runStudyWebSearch();
    }

    let studyFlashcardsSubject = 'all';
    let studyFlashcardIndex = 0;
    let studyFlashcardFlipped = false;

    function setStudyAiSubTab(tab) {
      if (tab !== 'videos' && activeStudyVideoPlayer) {
        revokeActiveVideoPlayerUrl();
        activeStudyVideoPlayer = null;
      }
      studyAiSubTab = ['reader', 'flashcards', 'books', 'search', 'videos', 'pomodoro'].includes(tab) ? tab : 'reader';
      if (studyAiSubTab === 'videos' && !studyOfflineVideosLoaded) {
        loadStudyVideosIndex().catch(() => {});
      }
      renderActiveToolPanel();
    }

    function setStudyFlashcardsSubject(subjKey) {
      studyFlashcardsSubject = subjKey || 'all';
      studyFlashcardIndex = 0;
      studyFlashcardFlipped = false;
      renderActiveToolPanel();
    }

    function flipActiveFlashcard() {
      studyFlashcardFlipped = !studyFlashcardFlipped;
      hapticTap(6);
      renderActiveToolPanel();
    }

    function stepActiveFlashcard(delta) {
      const list = getFilteredFlashcards();
      if (!list.length) return;
      studyFlashcardIndex = (studyFlashcardIndex + delta + list.length) % list.length;
      studyFlashcardFlipped = false;
      hapticTap(6);
      renderActiveToolPanel();
    }

    function getFilteredFlashcards() {
      const all = Array.isArray(state.flashcards) ? state.flashcards : [];
      if (studyFlashcardsSubject === 'all') return all;
      return all.filter(f => (f.subjectKey || 'geral') === studyFlashcardsSubject);
    }

    function markFlashcardReview(cardId, gotRight) {
      const card = (state.flashcards || []).find(f => f.id === cardId);
      if (!card) return;
      card.reviews = (Number(card.reviews) || 0) + 1;
      if (gotRight) card.hits = (Number(card.hits) || 0) + 1;
      card.lastReviewedAt = new Date().toISOString();
      hapticTap(gotRight ? 10 : 6);
      saveState();
      const list = getFilteredFlashcards();
      if (list.length > 1) {
        studyFlashcardIndex = (studyFlashcardIndex + 1) % list.length;
      }
      studyFlashcardFlipped = false;
      renderActiveToolPanel();
    }

    function addManualFlashcardFromForm(ev) {
      ev.preventDefault();
      const frontEl = document.getElementById('fc-front-input');
      const backEl = document.getElementById('fc-back-input');
      const subjEl = document.getElementById('fc-subj-input');
      const front = String(frontEl?.value || '').trim().slice(0, 260);
      const back = String(backEl?.value || '').trim().slice(0, 600);
      const subjectKey = String(subjEl?.value || (studyFlashcardsSubject !== 'all' ? studyFlashcardsSubject : 'geral'));
      if (!front || !back) {
        showToast('Preencha a pergunta (frente) e a resposta (verso).', 'warn');
        return;
      }
      state.flashcards = Array.isArray(state.flashcards) ? state.flashcards : [];
      state.flashcards.unshift({
        id: 'fc_' + uid(),
        subjectKey,
        front,
        back,
        hits: 0,
        reviews: 0,
        lastReviewedAt: ''
      });
      studyFlashcardIndex = 0;
      studyFlashcardFlipped = false;
      saveState();
      renderActiveToolPanel();
      showToast('Flashcard criado!', 'success');
    }

    function deleteFlashcard(cardId) {
      state.flashcards = (state.flashcards || []).filter(f => f.id !== cardId);
      studyFlashcardIndex = 0;
      studyFlashcardFlipped = false;
      saveState();
      renderActiveToolPanel();
    }

    function generateFlashcardsFromCurrentStudyResult() {
      if (!studyAiResult || (!studyAiResult.summary && !(studyAiResult.keyPoints || []).length)) {
        showToast('Gere primeiro um Guia ou Resumo em "Explicar & Resumir" para criar flashcards automáticos.', 'info');
        return;
      }
      const topic = String(studyAiResult.title || 'Estudo').replace(/^(Guia de Estudo|Resumo|Leitura de PDF|OCR da Imagem)\s*:\s*/i, '').trim();
      const targetSubj = (selectedNoteSubjectKey && selectedNoteSubjectKey !== 'geral') ? selectedNoteSubjectKey : (studyFlashcardsSubject !== 'all' ? studyFlashcardsSubject : 'geral');
      state.flashcards = Array.isArray(state.flashcards) ? state.flashcards : [];
      const existingFronts = new Set(state.flashcards.map(f => normalizeText(f.front)));
      let added = 0;

      if (studyAiResult.summary && studyAiResult.summary.trim().length >= 20) {
        const qMain = `Qual é a ideia central de ${topic}?`;
        if (!existingFronts.has(normalizeText(qMain))) {
          existingFronts.add(normalizeText(qMain));
          state.flashcards.unshift({
            id: 'fc_' + uid(),
            subjectKey: targetSubj,
            front: qMain.slice(0, 260),
            back: studyAiResult.summary.trim().slice(0, 580),
            hits: 0,
            reviews: 0,
            lastReviewedAt: ''
          });
          added++;
        }
      }

      (studyAiResult.keyPoints || []).slice(0, 6).forEach((pt, i) => {
        const cleanPt = String(pt || '').trim();
        if (cleanPt.length < 12) return;
        const colonIdx = cleanPt.indexOf(':');
        let front = '';
        let back = '';
        if (colonIdx >= 3 && colonIdx <= 70) {
          const head = cleanPt.slice(0, colonIdx).trim();
          const tail = cleanPt.slice(colonIdx + 1).trim();
          if (tail.length >= 8) {
            front = `${topic} — ${head}?`;
            back = tail;
          }
        }
        if (!front) {
          front = `${topic} — Ponto-chave #${i + 1}: complete ou explique`;
          back = cleanPt;
        }
        if (!existingFronts.has(normalizeText(front))) {
          existingFronts.add(normalizeText(front));
          state.flashcards.unshift({
            id: 'fc_' + uid(),
            subjectKey: targetSubj,
            front: front.slice(0, 260),
            back: back.slice(0, 580),
            hits: 0,
            reviews: 0,
            lastReviewedAt: ''
          });
          added++;
        }
      });

      studyAiSubTab = 'flashcards';
      studyFlashcardIndex = 0;
      studyFlashcardFlipped = false;
      saveState();
      renderActiveToolPanel();
      showToast(added > 0 ? `${added} flashcard(s) gerados para revisão ativa!` : 'Esses flashcards já estavam na sua lista.', 'success');
    }

    function generateFlashcardsFromNotes() {
      const notesMap = state.subjectNotes || {};
      const keys = (studyFlashcardsSubject !== 'all')
        ? [studyFlashcardsSubject]
        : Object.keys(notesMap);
      state.flashcards = Array.isArray(state.flashcards) ? state.flashcards : [];
      const existingFronts = new Set(state.flashcards.map(f => normalizeText(f.front)));
      let added = 0;

      for (const k of keys) {
        const rawText = String(notesMap[k]?.text || '').trim();
        if (!rawText) continue;
        const subjName = k === 'geral' ? 'Geral' : (getSubjectNameById(k) || 'Matéria');
        const lines = rawText.split(/\r?\n/).map(l => l.replace(/^[-*•·\d.)]+\s*/, '').trim()).filter(l => l.length >= 10);
        for (const line of lines.slice(0, 15)) {
          let front = '';
          let back = '';
          const sepMatch = line.match(/^([^:—–-]{3,75})\s*[:—–-]\s*(.{6,500})$/);
          if (sepMatch) {
            front = `${subjName}: O que significa "${sepMatch[1].trim()}"?`;
            back = sepMatch[2].trim();
          } else if (line.length >= 24) {
            const words = line.split(/\s+/);
            const preview = words.slice(0, Math.min(5, words.length)).join(' ');
            front = `${subjName}: Explique o tópico "${preview}…"`;
            back = line;
          }
          if (front && back && !existingFronts.has(normalizeText(front))) {
            existingFronts.add(normalizeText(front));
            state.flashcards.unshift({
              id: 'fc_' + uid(),
              subjectKey: k,
              front: front.slice(0, 260),
              back: back.slice(0, 580),
              hits: 0,
              reviews: 0,
              lastReviewedAt: ''
            });
            added++;
          }
        }
      }

      if (!added) {
        showToast('Escreva tópicos no formato "Conceito: explicação" no Caderno (ou gere um Guia em Explicar & Resumir) para criar flashcards.', 'info');
        return;
      }
      studyFlashcardIndex = 0;
      studyFlashcardFlipped = false;
      saveState();
      renderActiveToolPanel();
      showToast(`${added} flashcard(s) extraídos do seu Caderno!`, 'success');
    }

    function renderStudyFlashcardsSubTabHTML() {
      const allCards = Array.isArray(state.flashcards) ? state.flashcards : [];
      const filtered = getFilteredFlashcards();
      if (studyFlashcardIndex >= filtered.length) studyFlashcardIndex = 0;
      const activeCard = filtered[studyFlashcardIndex] || null;
      const defaultSubj = studyFlashcardsSubject !== 'all' ? studyFlashcardsSubject : (selectedNoteSubjectKey || 'geral');

      const filterOptions = [
        `<option value="all" ${studyFlashcardsSubject === 'all' ? 'selected' : ''}>Todas as matérias (${allCards.length})</option>`,
        `<option value="geral" ${studyFlashcardsSubject === 'geral' ? 'selected' : ''}>Geral</option>`,
        ...(state.subjects || []).map(s => `<option value="${escapeHTML(s.id)}" ${studyFlashcardsSubject === s.id ? 'selected' : ''}>${escapeHTML(s.name)}</option>`)
      ].join('');

      const createSubjOptions = [
        `<option value="geral" ${defaultSubj === 'geral' ? 'selected' : ''}>Geral</option>`,
        ...(state.subjects || []).map(s => `<option value="${escapeHTML(s.id)}" ${defaultSubj === s.id ? 'selected' : ''}>${escapeHTML(s.name)}</option>`)
      ].join('');

      const reviewerHtml = activeCard ? (() => {
        const subjLabel = activeCard.subjectKey === 'geral' ? 'Geral' : (getSubjectNameById(activeCard.subjectKey) || 'Geral');
        const accPct = activeCard.reviews > 0 ? Math.round((activeCard.hits / activeCard.reviews) * 100) : null;
        return `
          <div class="p-5 rounded-2xl surface-subtle border space-y-4" style="border-color: var(--border-subtle);">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-teal-600/15 text-teal-500">${escapeHTML(subjLabel)}</span>
                <span class="font-mono text-muted tabular-nums">Carta ${studyFlashcardIndex + 1} de ${filtered.length}</span>
              </div>
              <span class="text-[11px] font-mono text-muted tabular-nums">
                ${activeCard.reviews > 0 ? `${activeCard.hits}/${activeCard.reviews} acertos (${accPct}%)` : 'Ainda não revisada'}
              </span>
            </div>

            <button type="button" onclick="flipActiveFlashcard()"
              class="w-full min-h-[150px] p-5 rounded-2xl surface-card border hover:border-teal-500/50 transition text-center flex flex-col items-center justify-center gap-2 cursor-pointer"
              style="border-color: var(--border-subtle);">
              <span class="text-[10px] font-extrabold uppercase tracking-wider ${studyFlashcardFlipped ? 'text-emerald-500' : 'text-teal-500'}">
                ${studyFlashcardFlipped ? 'Resposta (Verso)' : 'Pergunta (Frente) · toque para virar'}
              </span>
              <p class="text-sm sm:text-base font-semibold leading-relaxed max-w-xl whitespace-pre-line">
                ${escapeHTML(studyFlashcardFlipped ? activeCard.back : activeCard.front)}
              </p>
            </button>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="stepActiveFlashcard(-1)" class="px-3 py-1.5 rounded-xl text-xs font-bold surface-card hover:border-teal-500/40 transition">◀</button>
                <button type="button" onclick="flipActiveFlashcard()" class="px-3.5 py-1.5 rounded-xl text-xs font-bold surface-card hover:border-teal-500/40 transition">
                  ${studyFlashcardFlipped ? 'Ver pergunta' : 'Mostrar resposta'}
                </button>
                <button type="button" onclick="stepActiveFlashcard(1)" class="px-3 py-1.5 rounded-xl text-xs font-bold surface-card hover:border-teal-500/40 transition">▶</button>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" onclick="markFlashcardReview('${escapeHTML(activeCard.id)}', false)"
                  class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 transition">
                  Revisar ↻
                </button>
                <button type="button" onclick="markFlashcardReview('${escapeHTML(activeCard.id)}', true)"
                  class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition">
                  Acertei ✓
                </button>
              </div>
            </div>
          </div>`;
      })() : `
        <div class="p-6 rounded-2xl surface-subtle text-center space-y-2">
          <p class="text-xs font-bold">Nenhum flashcard neste filtro ainda</p>
          <p class="text-[11px] text-muted max-w-md mx-auto">Gere automaticamente a partir das suas anotações do <strong>Caderno</strong>, de um guia em <strong>Explicar &amp; Resumir</strong> ou crie abaixo para memorizar fórmulas e conceitos antes da prova.</p>
        </div>`;

      return `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <select onchange="setStudyFlashcardsSubject(this.value)" aria-label="Filtrar flashcards por matéria"
              class="px-3 py-1.5 rounded-xl text-xs font-semibold surface-subtle outline-none focus:ring-2 focus:ring-teal-500 max-w-[240px]">
              ${filterOptions}
            </select>
            <div class="flex flex-wrap items-center gap-1.5">
              ${studyAiResult ? `
                <button type="button" onclick="generateFlashcardsFromCurrentStudyResult()"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition">
                  + Gerar do Guia atual
                </button>` : ''}
              <button type="button" onclick="generateFlashcardsFromNotes()"
                class="px-3 py-1.5 rounded-xl text-xs font-bold surface-subtle hover:border-teal-500/40 transition">
                + Extrair do Caderno
              </button>
            </div>
          </div>

          ${reviewerHtml}

          <form onsubmit="addManualFlashcardFromForm(event)" class="p-4 rounded-2xl surface-subtle space-y-2.5 border" style="border-color: var(--border-subtle);">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-extrabold">Novo Flashcard</p>
              <select id="fc-subj-input" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold surface-card outline-none">
                ${createSubjOptions}
              </select>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input id="fc-front-input" type="text" required maxlength="260" placeholder="Pergunta / Conceito (Frente)..."
                class="px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
              <input id="fc-back-input" type="text" required maxlength="600" placeholder="Resposta / Fórmula (Verso)..."
                class="px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div class="flex justify-end">
              <button type="submit" class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition">
                + Salvar Flashcard
              </button>
            </div>
          </form>

          ${filtered.length ? `
            <details class="rounded-2xl surface-subtle px-4 py-3 text-xs">
              <summary class="cursor-pointer font-bold text-muted hover:text-[var(--text-main)]">Gerenciar cartas deste filtro (${filtered.length})</summary>
              <div class="divide-y divide-hairline mt-2">
                ${filtered.map(c => `
                  <div class="py-2 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="font-semibold truncate">${escapeHTML(c.front)}</p>
                      <p class="text-[11px] text-muted truncate">${escapeHTML(c.back)}</p>
                    </div>
                    <button type="button" onclick="deleteFlashcard('${escapeHTML(c.id)}')" class="text-muted hover:text-rose-500 px-1.5 shrink-0">✕</button>
                  </div>`).join('')}
              </div>
            </details>` : ''}
        </div>`;
    }

    function setStudyAiMode(mode) {
      studyAiMode = ['summarize', 'vision_ocr', 'document_ai', 'study_qa'].includes(mode) ? mode : 'summarize';
      renderActiveToolPanel();
    }

    function handleStudyAiFileSelect(input) {
      const file = input && input.files && input.files[0];
      if (!file) return;
      const mime = String(file.type || '').toLowerCase() || (/\.(pdf)$/i.test(file.name || '') ? 'application/pdf' : '');
      const maxBytes = mime === 'application/pdf' ? (25 * 1024 * 1024) : (10 * 1024 * 1024);
      if (file.size > maxBytes) {
        studyAiError = mime === 'application/pdf'
          ? 'PDF muito grande. Escolha um arquivo de até 25 MB.'
          : 'Imagem muito grande. Escolha uma foto de até 10 MB.';
        renderActiveToolPanel();
        return;
      }
      if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(mime)) {
        studyAiError = 'Use imagem (PNG, JPG, WEBP) ou documento PDF.';
        renderActiveToolPanel();
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        studyAiFileMeta = {
          name: file.name,
          mimeType: mime,
          base64,
          dataUrl,
          sizeBytes: file.size || 0,
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
        };
        if (mime === 'application/pdf') studyAiMode = 'document_ai';
        else if (mime.startsWith('image/')) studyAiMode = 'vision_ocr';
        studyAiError = '';
        renderActiveToolPanel();
      };
      reader.readAsDataURL(file);
    }

    function clearStudyAiFile() {
      studyAiFileMeta = null;
      renderActiveToolPanel();
    }

    let studyAiKeyPanelOpen = false;

    function getLocalGeminiApiKey() {
      return String(SafeStorage.get(GEMINI_API_KEY_STORAGE) || '').trim();
    }

    function toggleStudyAiKeyPanel() {
      studyAiKeyPanelOpen = !studyAiKeyPanelOpen;
      renderActiveToolPanel();
    }

    function saveLocalGeminiApiKeyFromUI() {
      const inp = document.getElementById('study-ai-gemini-key-input');
      const val = String(inp ? inp.value : '').trim();
      if (!val) {
        clearLocalGeminiApiKey();
        return;
      }
      SafeStorage.set(GEMINI_API_KEY_STORAGE, val);
      studyAiKeyPanelOpen = false;
      studyAiError = '';
      renderActiveToolPanel();
      showToast('Chave Gemini salva apenas neste navegador!', 'success');
    }

    function clearLocalGeminiApiKey() {
      SafeStorage.set(GEMINI_API_KEY_STORAGE, '');
      try { window.localStorage.removeItem(GEMINI_API_KEY_STORAGE); } catch (e) {}
      studyAiKeyPanelOpen = false;
      renderActiveToolPanel();
      showToast('Chave Gemini removida deste aparelho.', 'info');
    }

    function decodeBase64ToUint8(b64) {
      const clean = String(b64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      const bin = atob(clean);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    function extractStudyDeadlinesAndCodes(rawText) {
      const text = String(rawText || '');
      let even3Code = '';
      const even3UrlMatch = text.match(/even3\.com\.br\/validarcertificado[^\s)]*[?&](?:codigo|code)=([A-Z0-9.\-_]{5,32})/i);
      const codeNearLabel = text.match(/(?:autenticidade|verifica[cç][aã]o|validar|c[oó]digo(?:\s+de\s+valida[cç][aã]o)?|even3)[^A-Z0-9\n]{0,28}([A-Z0-9]{4,12}(?:[.\-][A-Z0-9]{2,12})+|[A-Z0-9]{7,16}\d[A-Z0-9]*)/i);
      if (even3UrlMatch) even3Code = even3UrlMatch[1].toUpperCase();
      else if (codeNearLabel) even3Code = codeNearLabel[1].toUpperCase();

      const deadlines = [];
      const seenDeadlines = new Set();
      const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l.length >= 6);
      for (const line of lines) {
        const parsed = typeof parseDateFromPortugueseText === 'function' ? parseDateFromPortugueseText(line) : null;
        if (!parsed || !parsed.dueDate) continue;
        let label = parsed.matched ? line.replace(parsed.matched, ' ') : line;
        label = label.replace(/^[-–—•*:|\s]+|[-–—•*:|\s]+$/g, '').replace(/\s+/g, ' ').trim();
        if (label.length < 3) label = line.slice(0, 90);
        const key = `${parsed.dueDate}|${label.toLowerCase().slice(0, 48)}`;
        if (seenDeadlines.has(key)) continue;
        seenDeadlines.add(key);
        deadlines.push({ title: label.slice(0, 100), dateISO: parsed.dueDate });
        if (deadlines.length >= 8) break;
      }
      return { even3Code, deadlines };
    }

    let tesseractLoaderPromise = null;

    function ensureTesseractJs() {
      if (typeof window.Tesseract !== 'undefined') return Promise.resolve(window.Tesseract);
      if (tesseractLoaderPromise) return tesseractLoaderPromise;
      tesseractLoaderPromise = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        sc.async = true;
        sc.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Leitor OCR indisponível.')));
        sc.onerror = () => {
          tesseractLoaderPromise = null;
          reject(new Error('Sem conexão para baixar o motor de OCR da imagem.'));
        };
        document.head.appendChild(sc);
      });
      return tesseractLoaderPromise;
    }

    async function runLocalImageOcrViaTesseract(fileMeta) {
      studyAiLoadingStatus = 'Carregando leitor OCR no navegador...';
      renderActiveToolPanel();
      const TesseractLib = await ensureTesseractJs();
      studyAiLoadingStatus = 'Lendo texto da foto (OCR em português)...';
      renderActiveToolPanel();
      const imgSrc = fileMeta.dataUrl || `data:${fileMeta.mimeType};base64,${fileMeta.base64}`;
      const res = await TesseractLib.recognize(imgSrc, 'por', {
        logger: m => {
          if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
            studyAiLoadingStatus = `Transcrevendo imagem (${Math.round(m.progress * 100)}%)...`;
            const btn = document.getElementById('study-ai-submit-btn');
            if (btn) btn.textContent = studyAiLoadingStatus;
          }
        }
      });
      return String(res?.data?.text || '').trim();
    }

    function extractCleanStudyTopic(rawQuery) {
      let q = String(rawQuery || '').replace(/\r?\n+/g, ' ').trim();
      q = q
        .replace(/^(me\s+explica|explica|explique|ensina|me\s+ajuda\s+com|como\s+estudar|como\s+aprender|como\s+funciona|como\s+calcular|como\s+resolver|o\s+que\s+[eé]|o\s+que\s+s[aã]o|qual\s+[eé]|resumo\s+sobre|resumo\s+de|roteiro\s+de\s+estudo\s+de|quero\s+estudar|estudar|duvida\s+de|d[uú]vida\s+sobre)\s+/i, '')
        .replace(/[?!.]+$/g, '')
        .replace(/\s*[-–—]\s*(integrado|subsequente|superior|turma\s+\w+|ifmg).*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      return q || String(rawQuery || '').trim();
    }

    function splitPortugueseSentences(text) {
      const normalized = String(text || '').replace(/\r?\n+/g, '. ').replace(/\s+/g, ' ').trim();
      if (!normalized) return [];
      const matches = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [normalized];
      return matches
        .map(s => s.replace(/^[.\s]+/, '').trim())
        .filter(s => s.length >= 24 && s.length <= 360);
    }

    async function buildEncyclopedicStudyGuide(rawInput) {
      const cleanTopic = extractCleanStudyTopic(rawInput);
      const baseTopicNoRoman = cleanTopic.replace(/\s+(?:I|II|III|IV|1|2|3)$/i, '').trim() || cleanTopic;
      const matchedSubj = (state.subjects || []).find(s => {
        const sn = normalizeText(s.name);
        const tn = normalizeText(baseTopicNoRoman);
        return sn && tn && (sn.includes(tn) || tn.includes(sn));
      });
      const stagesCount = state.config.stages === 4 ? 4 : 3;
      const stageNeed = matchedSubj ? computeSubjectStageNeedSummary(matchedSubj, stagesCount, state.config.meta) : null;

      let articleTitle = '';
      let articleExtract = '';
      let articleUrl = '';
      let books = [];

      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        const fetchWikiTopic = async (term) => {
          const sRes = await fetch(`https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&srlimit=3&utf8=1&format=json&origin=*`);
          if (!sRes.ok) return null;
          const sData = await sRes.json();
          const firstHit = (sData?.query?.search || [])[0];
          if (!firstHit || !firstHit.title) return null;
          const exRes = await fetch(`https://pt.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(firstHit.title)}&format=json&origin=*`);
          if (!exRes.ok) return null;
          const exData = await exRes.json();
          const pages = exData?.query?.pages || {};
          const firstPage = Object.values(pages)[0];
          const extract = String(firstPage?.extract || '').trim();
          if (!extract) return null;
          return {
            title: String(firstPage?.title || firstHit.title),
            extract,
            url: `https://pt.wikipedia.org/wiki/${encodeURIComponent(String(firstPage?.title || firstHit.title).replace(/\s+/g, '_'))}`
          };
        };

        const [wikiData, booksData] = await Promise.all([
          fetchWikiTopic(cleanTopic).then(r => r || (baseTopicNoRoman !== cleanTopic ? fetchWikiTopic(baseTopicNoRoman) : null)).catch(() => null),
          fetchGoogleBooksClientSide(baseTopicNoRoman).then(arr => arr.slice(0, 2)).catch(() => [])
        ]);

        if (wikiData) {
          articleTitle = wikiData.title;
          articleExtract = wikiData.extract;
          articleUrl = wikiData.url;
        }
        books = booksData || [];
      }

      const keyPoints = [];
      let summary = '';

      if (articleExtract) {
        const sents = splitPortugueseSentences(articleExtract);
        summary = sents.slice(0, 3).join(' ') || articleExtract.slice(0, 480);
        sents.slice(3, 7).forEach(s => keyPoints.push(s));
      } else {
        summary = `Roteiro estruturado para estudar "${cleanTopic}" com foco em provas e listas do IFMG.`;
      }

      if (matchedSubj) {
        const tot = getSubjectTotal(matchedSubj);
        keyPoints.unshift(
          stageNeed
            ? `Situação no Boletim (${matchedSubj.name}): ${formatNumBR(tot)} pts acumulados · ${stageNeed.label}.`
            : `Situação no Boletim (${matchedSubj.name}): ${formatNumBR(tot)} pts acumulados (meta atingida).`
        );
      }

      keyPoints.push(
        `Passo 1 (Teoria ativa · 25 min): leia os conceitos-chave de ${baseTopicNoRoman} e anote fórmulas/definições com suas palavras no Caderno.`,
        `Passo 2 (Prática): resolva ao menos 3 exercícios graduais sobre ${baseTopicNoRoman} antes de consultar o gabarito.`
      );

      if (books.length) {
        books.forEach(b => {
          const auth = (b.authors || [])[0] ? ` (${b.authors[0]})` : '';
          keyPoints.push(`Bibliografia sugerida: ${b.title}${auth}.`);
        });
      }

      const studyLinks = [
        { label: `Videoaulas: ${baseTopicNoRoman}`, action: 'videos', query: baseTopicNoRoman },
        { label: 'Iniciar Pomodoro (25 min)', action: 'pomodoro', query: matchedSubj ? matchedSubj.name : baseTopicNoRoman },
        { label: 'Exercícios Resolvidos ↗', url: `https://www.youtube.com/results?search_query=${encodeURIComponent(baseTopicNoRoman + ' exercicios resolvidos aula')}` }
      ];
      if (articleUrl) {
        studyLinks.push({ label: `Artigo: ${articleTitle} ↗`, url: articleUrl });
      }

      return {
        title: `Guia de Estudo: ${articleTitle || cleanTopic}`,
        summary,
        keyPoints: keyPoints.slice(0, 6),
        deadlines: [],
        even3Code: '',
        extractedText: '',
        studyLinks
      };
    }

    async function analyzeStudyContentLocally({ mode, text, fileMeta }) {
      let extractedText = '';
      if (fileMeta && fileMeta.mimeType === 'application/pdf' && fileMeta.base64) {
        studyAiLoadingStatus = 'Extraindo texto do PDF...';
        renderActiveToolPanel();
        const uint8 = decodeBase64ToUint8(fileMeta.base64);
        let pdfRes = await extractPdfViaNativeStreams(uint8).catch(() => null);
        if (!pdfRes || !pdfRes.text || pdfRes.text.trim().length < 20) {
          pdfRes = await extractPdfViaPdfJs(uint8).catch(() => null);
        }
        extractedText = String((pdfRes && pdfRes.text) || '').replace(/^#META:\s*/gm, '').trim();
      } else if (fileMeta && String(fileMeta.mimeType || '').startsWith('image/')) {
        try {
          extractedText = await runLocalImageOcrViaTesseract(fileMeta);
        } catch (ocrErr) {
          if (!String(text || '').trim()) {
            return {
              title: `Foto anexada — ${fileMeta.name || 'Imagem'}`,
              summary: (ocrErr && ocrErr.message ? ocrErr.message + ' ' : '') + 'Conecte-se à internet para o OCR automático no navegador ou informe uma Chave Gemini opcional acima.',
              keyPoints: [
                'Com internet ativa, o Radar baixa o leitor OCR em português automaticamente sem precisar de chave.',
                'Para documentos em PDF ou textos colados, a leitura já funciona 100% offline.'
              ],
              deadlines: [],
              even3Code: '',
              extractedText: ''
            };
          }
        }
      }

      const rawUserText = String(text || '').trim();
      const combined = [rawUserText, extractedText].filter(Boolean).join('\n\n').trim();
      if (!combined) {
        throw new Error('Não foi possível identificar texto legível neste arquivo. Tente uma imagem mais nítida, outro PDF ou digite o assunto acima.');
      }

      // Se o aluno digitou uma matéria, tópico curto ou pergunta (sem arquivo anexado), gera um Guia de Estudo real!
      const lineCount = rawUserText.split(/\r?\n/).filter(l => l.trim()).length;
      const looksLikeTopicOrQuestion = !fileMeta && (
        mode === 'study_qa' ||
        rawUserText.length < 260 ||
        (lineCount <= 3 && rawUserText.length < 420 && /[?]$|^(me\s+explica|explica|explique|como\s+|o\s+que\s+|estudar\s+|resumo\s+de\s+|resumo\s+sobre\s+)/i.test(rawUserText))
      );
      if (looksLikeTopicOrQuestion) {
        studyAiLoadingStatus = 'Montando guia de estudo e buscando referências...';
        renderActiveToolPanel();
        return await buildEncyclopedicStudyGuide(rawUserText);
      }

      const { even3Code, deadlines } = extractStudyDeadlinesAndCodes(combined);
      const cleanLines = combined
        .split(/\r?\n/)
        .map(l => l.replace(/\s+/g, ' ').trim())
        .filter(l => l.length >= 3);

      const firstHeading = cleanLines.find(l => l.length >= 5 && l.length <= 90) || (fileMeta ? fileMeta.name : 'Resumo de Estudo');
      const rawSentences = splitPortugueseSentences(combined);

      const stop = new Set(['para','como','mais','sobre','entre','pelo','pela','pelos','pelas','este','esta','esse','essa','isso','aqui','onde','quando','muito','mesmo','tambem','ainda','cada','todo','toda','todos','todas','sera','serao','deve','devem','pode','podem','fazer','apos','antes','desde','ate']);
      const freq = {};
      const tokenize = (s) => normalizeText(s).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !stop.has(w));
      rawSentences.forEach(s => tokenize(s).forEach(w => { freq[w] = (freq[w] || 0) + 1; }));

      const scored = rawSentences.map((s, idx) => {
        const words = tokenize(s);
        let score = words.reduce((acc, w) => acc + Math.min(5, freq[w] || 0), 0) / Math.max(1, Math.sqrt(words.length));
        if (/\b(objetivo|importante|prazo|entrega|prova|avaliacao|requisito|resumo|conclusao|definicao|conceito|formula|regra|data|nota|certificado|carga\s+horaria)\b/i.test(normalizeText(s))) {
          score += 3.5;
        }
        if (/\d/.test(s)) score += 1.1;
        if (idx === 0) score += 2.0;
        return { s, idx, score };
      });

      scored.sort((a, b) => b.score - a.score);
      const topSummary = scored.slice(0, 3).sort((a, b) => a.idx - b.idx).map(x => x.s);
      const summary = topSummary.length
        ? topSummary.join(' ')
        : combined.slice(0, 420) + (combined.length > 420 ? '…' : '');

      const pickedSet = new Set(topSummary);
      const keyPoints = scored
        .filter(x => !pickedSet.has(x.s))
        .slice(0, 5)
        .sort((a, b) => a.idx - b.idx)
        .map(x => x.s);

      if (!keyPoints.length && cleanLines.length > 1) {
        cleanLines.slice(0, 5).forEach(l => keyPoints.push(l.slice(0, 200)));
      }

      const modePrefix = fileMeta && String(fileMeta.mimeType || '').startsWith('image/')
        ? 'OCR da Imagem'
        : (mode === 'document_ai' ? 'Leitura de PDF' : 'Resumo');
      return {
        title: `${modePrefix}: ${firstHeading.slice(0, 72)}`,
        summary,
        keyPoints,
        deadlines,
        even3Code,
        extractedText: extractedText ? extractedText.slice(0, 6000) : '',
        studyLinks: [
          { label: 'Iniciar Pomodoro (25 min)', action: 'pomodoro', query: firstHeading.slice(0, 60) }
        ]
      };
    }

    async function analyzeStudyWithGeminiDirect(apiKey, { mode, text, fileMeta }) {
      const modeInstructions = {
        summarize: 'Resuma o conteúdo acadêmico/edital de forma clara e objetiva para um estudante do IFMG, destacando prazos e pontos-chave.',
        vision_ocr: 'Transcreva fielmente o texto da imagem (quadro, slide ou certificado), extraia código de verificação Even3 se houver e resuma os pontos principais.',
        document_ai: 'Analise o PDF anexado, extraia um resumo claro, os tópicos essenciais, eventuais datas/prazos e código Even3 se for certificado.',
        study_qa: 'Explique o assunto ou dúvida passo a passo em linguagem didática, com exemplos práticos e tópicos de revisão para prova.'
      };

      let effectiveText = String(text || '').trim();
      let sendInlineBinary = Boolean(fileMeta && fileMeta.base64 && fileMeta.mimeType);

      // Se o PDF passar de 6 MB, extrai o texto localmente antes de enviar ao Gemini
      if (sendInlineBinary && fileMeta.mimeType === 'application/pdf' && (fileMeta.sizeBytes || 0) > 6 * 1024 * 1024) {
        const uint8 = decodeBase64ToUint8(fileMeta.base64);
        let pdfRes = await extractPdfViaNativeStreams(uint8).catch(() => null);
        if (!pdfRes || !pdfRes.text || pdfRes.text.trim().length < 20) {
          pdfRes = await extractPdfViaPdfJs(uint8).catch(() => null);
        }
        if (pdfRes && pdfRes.text) {
          effectiveText = [effectiveText, pdfRes.text.slice(0, 28000)].filter(Boolean).join('\n\n');
          sendInlineBinary = false;
        }
      }

      const prompt = [
        modeInstructions[mode] || modeInstructions.summarize,
        'Responda ESTRITAMENTE em JSON válido em português (pt-BR) com o formato:',
        '{"title":"Título curto","summary":"Explicação ou resumo claro em 2 a 5 frases","keyPoints":["Ponto 1","Ponto 2"],"deadlines":[{"title":"Descrição","dateISO":"YYYY-MM-DD"}],"even3Code":"CODIGO_SE_HOUVER_OU_VAZIO","extractedText":"Transcrição relevante se for foto/PDF ou vazio"}',
        effectiveText ? `\nConteúdo / pergunta do aluno:\n${effectiveText}` : ''
      ].filter(Boolean).join('\n');

      const parts = [{ text: prompt }];
      if (sendInlineBinary) {
        const cleanB64 = String(fileMeta.base64).replace(/^data:[^;]+;base64,/, '').trim();
        parts.push({ inlineData: { mimeType: fileMeta.mimeType, data: cleanB64 } });
      }

      const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
      let payload = {};
      let okRes = false;
      let lastErrMsg = '';

      for (const modelName of models) {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.25,
              responseMimeType: 'application/json'
            }
          })
        });
        payload = await res.json().catch(() => ({}));
        if (res.ok) {
          okRes = true;
          break;
        }
        lastErrMsg = payload?.error?.message || `Erro Gemini HTTP ${res.status}`;
        if (lastErrMsg.includes('API_KEY_INVALID')) {
          throw new Error('Chave Gemini inválida. Confira ou remova a chave em "Chave Gemini (opcional)".');
        }
        if (res.status !== 404 && res.status !== 429 && res.status !== 503) break;
      }

      if (!okRes) {
        throw new Error(lastErrMsg || 'Não foi possível consultar o Gemini agora.');
      }
      const rawJson = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      let parsed = {};
      try {
        parsed = JSON.parse(rawJson);
      } catch (_) {
        const m = rawJson.match(/\{[\s\S]*\}/);
        parsed = m ? JSON.parse(m[0]) : { title: 'Resposta da IA', summary: rawJson };
      }
      const cleanTopic = extractCleanStudyTopic(text || parsed.title || '');
      return {
        title: String(parsed.title || 'Análise com Gemini').slice(0, 120),
        summary: String(parsed.summary || '').trim(),
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(x => String(x || '').trim()).filter(Boolean).slice(0, 8) : [],
        deadlines: Array.isArray(parsed.deadlines)
          ? parsed.deadlines.filter(d => d && d.title).map(d => ({ title: String(d.title).slice(0, 110), dateISO: String(d.dateISO || '').slice(0, 10) })).slice(0, 8)
          : [],
        even3Code: String(parsed.even3Code || '').trim(),
        extractedText: String(parsed.extractedText || '').trim(),
        studyLinks: cleanTopic ? [
          { label: `Videoaulas: ${cleanTopic.slice(0, 36)}`, action: 'videos', query: cleanTopic.slice(0, 60) },
          { label: 'Iniciar Pomodoro (25 min)', action: 'pomodoro', query: cleanTopic.slice(0, 60) }
        ] : []
      };
    }

    async function runStudyAiAnalyze(ev) {
      if (ev) ev.preventDefault();
      const inputEl = document.getElementById('study-ai-input');
      if (inputEl) studyAiTextDraft = inputEl.value;
      if (!studyAiTextDraft.trim() && !studyAiFileMeta) {
        studyAiError = 'Digite uma matéria/dúvida, cole um texto ou anexe uma foto/PDF.';
        renderActiveToolPanel();
        return;
      }
      studyAiLoading = true;
      studyAiLoadingStatus = 'Analisando...';
      studyAiError = '';
      renderActiveToolPanel();
      try {
        const localKey = getLocalGeminiApiKey();
        const reqPayload = {
          mode: studyAiMode,
          text: studyAiTextDraft.trim(),
          fileMeta: studyAiFileMeta
        };
        if (localKey) {
          try {
            studyAiResult = await analyzeStudyWithGeminiDirect(localKey, reqPayload);
          } catch (gemErr) {
            if (String(gemErr?.message || '').includes('Chave Gemini inválida')) throw gemErr;
            studyAiResult = await analyzeStudyContentLocally(reqPayload);
          }
        } else {
          studyAiResult = await analyzeStudyContentLocally(reqPayload);
        }
      } catch (err) {
        studyAiError = (err && err.message) || 'Não foi possível analisar este conteúdo.';
      } finally {
        studyAiLoading = false;
        studyAiLoadingStatus = '';
        renderActiveToolPanel();
      }
    }

    function saveStudyNoteEntry(title, bodyText, linkUrl, linkLabel) {
      state.subjectNotes = state.subjectNotes || {};
      const key = 'geral';
      const cur = state.subjectNotes[key] || { text: '', links: [], updatedAt: '' };
      if (bodyText) {
        const block = `${title ? `[${title}]\n` : ''}${bodyText.trim()}`;
        cur.text = cur.text ? `${cur.text.trim()}\n\n${block}` : block;
      }
      if (linkUrl && /^https?:\/\//i.test(linkUrl)) {
        cur.links = Array.isArray(cur.links) ? cur.links : [];
        if (!cur.links.some(l => l.url === linkUrl)) {
          cur.links.push({ id: uid(), title: String(linkLabel || title || 'Link').slice(0, 90), url: linkUrl });
        }
      }
      cur.updatedAt = new Date().toISOString();
      state.subjectNotes[key] = cur;
      saveState();
      updateOptionsMenuMeta();
      showToast('Salvo no Caderno & Links!', 'success');
    }

    function saveStudyAiResultToNotes() {
      if (!studyAiResult) return;
      const bullets = (studyAiResult.keyPoints || []).map(p => `• ${p}`).join('\n');
      const body = [studyAiResult.summary, bullets, studyAiResult.extractedText ? `Texto extraído:\n${studyAiResult.extractedText}` : ''].filter(Boolean).join('\n\n');
      saveStudyNoteEntry(studyAiResult.title, body, '', '');
    }

    function addStudyAiDeadlineToToday(idx) {
      const d = studyAiResult && Array.isArray(studyAiResult.deadlines) ? studyAiResult.deadlines[idx] : null;
      if (!d || !d.title) return;
      state.dailyChecklist = Array.isArray(state.dailyChecklist) ? state.dailyChecklist : [];
      const label = d.dateISO ? `${d.title} (${formatDateBR(d.dateISO)})` : d.title;
      state.dailyChecklist.unshift({
        id: uid(),
        text: label.slice(0, 140),
        done: false,
      });
      saveState();
      renderAll();
      showToast(`Prazo "${d.title}" salvo no checklist do Modo Hoje!`, 'success');
    }

    function addStudyAiEven3Code() {
      const code = studyAiResult && studyAiResult.even3Code ? studyAiResult.even3Code : '';
      if (!code) return;
      state.even3Certificates = Array.isArray(state.even3Certificates) ? state.even3Certificates : [];
      state.even3Certificates.unshift({
        id: uid(),
        title: (studyAiResult && studyAiResult.title) || 'Certificado Even3',
        event: 'Detectado via OCR / PDF',
        hours: 0,
        code,
        url: '',
        date: new Date().toISOString().slice(0, 10),
      });
      saveState();
      updateOptionsMenuMeta();
      showToast(`Código Even3 (${code}) salvo em Certificados Even3!`, 'success');
    }

    function formatBookAbntCitation(info) {
      const title = String(info?.title || 'Sem título').trim();
      const subtitle = String(info?.subtitle || '').trim();
      const fullTitle = subtitle ? `${title}: ${subtitle}` : title;
      const publisher = String(info?.publisher || 's.n.').trim();
      const yearMatch = String(info?.publishedDate || '').match(/\b(18|19|20)\d{2}\b/);
      const year = yearMatch ? yearMatch[0] : 's.d.';
      const authors = Array.isArray(info?.authors) ? info.authors.map(a => String(a || '').trim()).filter(Boolean) : [];

      const fmtOneAuthor = (name) => {
        const parts = name.split(/\s+/).filter(Boolean);
        if (parts.length <= 1) return name.toUpperCase();
        const suffixes = new Set(['JUNIOR', 'JÚNIOR', 'JR', 'JR.', 'FILHO', 'NETO', 'SOBRINHO']);
        let last = parts.pop();
        if (parts.length >= 2 && suffixes.has(last.toUpperCase().replace(/\./g, ''))) {
          last = `${parts.pop()} ${last}`;
        }
        return `${last.toUpperCase()}, ${parts.join(' ')}`;
      };

      let authorPart = '';
      if (authors.length > 3) {
        authorPart = `${fmtOneAuthor(authors[0])} et al.`;
      } else if (authors.length > 0) {
        authorPart = authors.map(fmtOneAuthor).join('; ') + '.';
      }

      if (authorPart) {
        return `${authorPart.replace(/\.\.$/, '.')} ${fullTitle}. ${publisher}, ${year}.`;
      }
      const words = fullTitle.split(/\s+/);
      const lead = (words.shift() || fullTitle).toUpperCase();
      const rest = words.length ? ' ' + words.join(' ') : '';
      return `${lead}${rest}. ${publisher}, ${year}.`;
    }

    async function fetchGoogleBooksClientSide(query) {
      const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=12&printType=books`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Não foi possível consultar o Google Books agora.');
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      return items.map(it => {
        const info = it?.volumeInfo || {};
        const rawThumb = info?.imageLinks?.thumbnail || info?.imageLinks?.smallThumbnail || '';
        const thumbnail = rawThumb ? String(rawThumb).replace(/^http:\/\//i, 'https://') : '';
        const rawLink = info?.previewLink || info?.infoLink || '';
        const previewLink = rawLink ? String(rawLink).replace(/^http:\/\//i, 'https://') : '';
        return {
          id: String(it?.id || uid()),
          title: info.subtitle ? `${info.title || 'Livro'}: ${info.subtitle}` : String(info.title || 'Livro'),
          authors: Array.isArray(info.authors) ? info.authors : [],
          publishedDate: String(info.publishedDate || ''),
          publisher: String(info.publisher || ''),
          description: String(info.description || ''),
          thumbnail,
          previewLink,
          abntCitation: formatBookAbntCitation(info)
        };
      });
    }

    async function runStudyBooksSearch(ev) {
      if (ev) ev.preventDefault();
      const inputEl = document.getElementById('study-books-input');
      if (inputEl) studyBooksQuery = inputEl.value.trim();
      if (!studyBooksQuery) {
        studyBooksError = 'Digite o nome de um livro, autor ou matéria.';
        renderActiveToolPanel();
        return;
      }
      studyBooksLoading = true;
      studyBooksError = '';
      renderActiveToolPanel();
      try {
        studyBooksResults = await fetchGoogleBooksClientSide(studyBooksQuery);
      } catch (directErr) {
        if (!isStaticGithubPagesHost()) {
          try {
            const res = await fetch(`./api/study/books?q=${encodeURIComponent(studyBooksQuery)}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erro ao buscar no Google Books.');
            studyBooksResults = Array.isArray(data.books) ? data.books : [];
          } catch (err) {
            studyBooksError = (err && err.message) || 'Erro ao buscar livros.';
          }
        } else {
          studyBooksError = (directErr && directErr.message) || 'Verifique sua internet para consultar o Google Books.';
        }
      } finally {
        studyBooksLoading = false;
        renderActiveToolPanel();
      }
    }

    function copyBookAbnt(idx) {
      const b = studyBooksResults[idx];
      if (!b || !b.abntCitation) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(b.abntCitation).then(() => showToast('Referência ABNT copiada!', 'success')).catch(() => showToast(b.abntCitation, 'info'));
      }
    }

    function saveBookToNotes(idx) {
      const b = studyBooksResults[idx];
      if (!b) return;
      saveStudyNoteEntry(`Livro: ${b.title}`, `Referência ABNT:\n${b.abntCitation}`, b.previewLink, b.title);
    }

    function setStudySearchScope(scope) {
      studySearchScope = scope === 'youtube' ? 'youtube' : 'academic';
      renderActiveToolPanel();
    }

    async function fetchYoutubeDirectVideosViaMirrors(query) {
      const mirrors = [
        `https://pipedapi.kavin.rocks/search?q=${encodeURIComponent(query + ' videoaula')}&filter=videos`,
        `https://pipedapi.adminforge.de/search?q=${encodeURIComponent(query + ' videoaula')}&filter=videos`
      ];
      for (const apiUrl of mirrors) {
        try {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const tId = ctrl ? setTimeout(() => ctrl.abort(), 2800) : null;
          const res = await fetch(apiUrl, ctrl ? { signal: ctrl.signal } : {});
          if (tId) clearTimeout(tId);
          if (!res.ok) continue;
          const data = await res.json();
          const items = Array.isArray(data?.items) ? data.items : [];
          const videos = [];
          for (const it of items) {
            const rawPath = String(it?.url || '');
            const m = rawPath.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
            if (!m) continue;
            const title = String(it?.title || 'Videoaula').trim();
            const uploader = String(it?.uploaderName || '').trim();
            const durSec = Number(it?.duration) || 0;
            const durLbl = durSec > 0 ? ` (${Math.floor(durSec / 60)} min)` : '';
            videos.push({
              title: `${title}${uploader ? ' · ' + uploader : ''}${durLbl}`,
              url: `https://www.youtube.com/watch?v=${m[1]}`
            });
            if (videos.length >= 5) break;
          }
          if (videos.length) return videos;
        } catch (_) {}
      }
      return [];
    }

    async function runClientSideStudySearch(query, scope) {
      const q = String(query || '').trim();
      const stripHtmlTags = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&').trim();

      if (scope === 'youtube') {
        const directYtId = typeof extractYoutubeVideoId === 'function' ? extractYoutubeVideoId(q) : '';
        if (directYtId) {
          return {
            summary: 'Link direto do YouTube identificado. Clique em "+ Meus Vídeos" para guardar e assistir dentro do Radar.',
            sources: [{ title: `Vídeo do YouTube (${directYtId})`, url: `https://www.youtube.com/watch?v=${directYtId}` }]
          };
        }
        const [wikiRes, directVideos] = await Promise.all([
          fetch(`https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=2&utf8=1&format=json&origin=*`)
            .then(r => (r.ok ? r.json() : null))
            .catch(() => null),
          fetchYoutubeDirectVideosViaMirrors(q).catch(() => [])
        ]);

        let wikiOverview = '';
        const hits = wikiRes?.query?.search || [];
        if (hits.length) {
          wikiOverview = hits.map(h => `• ${h.title}: ${stripHtmlTags(h.snippet)}…`).join('\n');
        }

        const curatedLinks = [
          { title: `YouTube · Buscar videoaulas completas sobre ${q}`, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q + ' videoaula completa')}` },
          { title: `YouTube · Exercícios resolvidos de ${q}`, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q + ' exercicios resolvidos')}` },
          { title: `UNIVESP TV · Aulas universitárias (${q})`, url: `https://www.youtube.com/@univesptv/search?query=${encodeURIComponent(q)}` },
          { title: `Khan Academy Brasil · ${q}`, url: `https://pt.khanacademy.org/search?referer=%2F&page_search_query=${encodeURIComponent(q)}` }
        ];

        return {
          summary: wikiOverview
            ? `Resumo rápido sobre "${q}":\n${wikiOverview}\n\n${directVideos.length ? 'Videoaulas encontradas (clique em "+ Meus Vídeos" para assistir no player do Radar):' : 'Roteiros de videoaulas prontos para abrir:'}`
            : `Videoaulas e roteiros sobre "${q}" prontos para abrir ou salvar em Meus Vídeos:`,
          sources: [...directVideos, ...curatedLinks]
        };
      }

      // Busca Acadêmica direta (Wikipedia PT + OpenAlex + SciELO/Scholar)
      const [wikiHits, openAlexWorks] = await Promise.all([
        fetch(`https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&utf8=1&format=json&origin=*`)
          .then(r => (r.ok ? r.json() : null))
          .then(d => (d?.query?.search || []))
          .catch(() => []),
        fetch(`https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=4`)
          .then(r => (r.ok ? r.json() : null))
          .then(d => (Array.isArray(d?.results) ? d.results : []))
          .catch(() => [])
      ]);

      const summaryParts = [];
      const sources = [];

      if (wikiHits.length) {
        summaryParts.push('Síntese enciclopédica:');
        wikiHits.forEach(h => {
          summaryParts.push(`• ${h.title}: ${stripHtmlTags(h.snippet)}…`);
          sources.push({
            title: `Wikipédia · ${h.title}`,
            url: `https://pt.wikipedia.org/wiki/${encodeURIComponent(String(h.title).replace(/\s+/g, '_'))}`
          });
        });
      }

      if (openAlexWorks.length) {
        if (summaryParts.length) summaryParts.push('');
        summaryParts.push('Artigos e publicações científicas (OpenAlex):');
        openAlexWorks.forEach(w => {
          const title = String(w?.display_name || w?.title || 'Artigo acadêmico').trim();
          const yr = w?.publication_year ? ` (${w.publication_year})` : '';
          const authors = Array.isArray(w?.authorships)
            ? w.authorships.slice(0, 2).map(a => a?.author?.display_name).filter(Boolean).join(', ')
            : '';
          summaryParts.push(`• ${title}${yr}${authors ? ` — ${authors}` : ''}`);
          const url = w?.open_access?.oa_url || w?.doi || w?.primary_location?.landing_page_url || w?.id || '';
          if (url && /^https?:\/\//i.test(url)) {
            sources.push({ title: `Artigo${yr}: ${title.slice(0, 85)}`, url });
          }
        });
      }

      sources.push(
        { title: `Google Acadêmico · Pesquisar "${q}"`, url: `https://scholar.google.com.br/scholar?hl=pt-BR&q=${encodeURIComponent(q)}` },
        { title: `SciELO Brasil · Artigos sobre "${q}"`, url: `https://search.scielo.org/?lang=pt&q=${encodeURIComponent(q)}` }
      );

      return {
        summary: summaryParts.length
          ? summaryParts.join('\n')
          : `Fontes acadêmicas selecionadas para "${q}". Clique para abrir ou salvar no seu Caderno:`,
        sources
      };
    }

    async function runStudyWebSearch(ev) {
      if (ev) ev.preventDefault();
      const inputEl = document.getElementById('study-search-input');
      if (inputEl) studySearchQuery = inputEl.value.trim();
      if (!studySearchQuery) {
        studySearchError = 'Digite um assunto ou disciplina para pesquisar.';
        renderActiveToolPanel();
        return;
      }
      studySearchLoading = true;
      studySearchError = '';
      renderActiveToolPanel();
      try {
        if (!isStaticGithubPagesHost()) {
          try {
            const res = await fetch('./api/study/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ query: studySearchQuery, scope: studySearchScope }),
            });
            if (res.status === 404 || res.status === 405) {
              studySearchResult = await runClientSideStudySearch(studySearchQuery, studySearchScope);
            } else {
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || 'Não foi possível pesquisar agora.');
              studySearchResult = data;
            }
          } catch (_) {
            studySearchResult = await runClientSideStudySearch(studySearchQuery, studySearchScope);
          }
        } else {
          studySearchResult = await runClientSideStudySearch(studySearchQuery, studySearchScope);
        }
      } catch (err) {
        studySearchError = (err && err.message) || 'Erro ao realizar pesquisa.';
      } finally {
        studySearchLoading = false;
        renderActiveToolPanel();
      }
    }

    function saveSearchSourceToNotes(idx) {
      const src = studySearchResult && Array.isArray(studySearchResult.sources) ? studySearchResult.sources[idx] : null;
      if (!src || !src.url) return;
      saveStudyNoteEntry('', '', src.url, src.title || 'Link de estudo');
    }

    function saveSearchSourceToVideos(idx) {
      const src = studySearchResult && Array.isArray(studySearchResult.sources) ? studySearchResult.sources[idx] : null;
      if (!src || !src.url) return;
      const targetSubject = (studyVideosSubject && studyVideosSubject !== 'all') ? studyVideosSubject : 'geral';
      saveVideoLinkItem(src.title || 'Videoaula', src.url, targetSubject);
    }

    function renderStudyVideosSubTabHTML() {
      const savedLinks = (Array.isArray(state.savedVideos) ? state.savedVideos : []).map(v => ({
        ...v,
        kind: 'link',
      }));
      const offlineItems = (Array.isArray(studyOfflineVideosMeta) ? studyOfflineVideosMeta : []).map(v => ({
        ...v,
        kind: 'offline',
      }));
      const allItems = [...offlineItems, ...savedLinks].sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );

      const filtered = allItems.filter(it => {
        if (studyVideosSubject !== 'all' && (it.subjectKey || 'geral') !== studyVideosSubject) return false;
        if (studyVideosFilter === 'unwatched' && it.watched) return false;
        if (studyVideosFilter === 'watched' && !it.watched) return false;
        return true;
      });

      const subjectOptions = [
        `<option value="all" ${studyVideosSubject === 'all' ? 'selected' : ''}>Todas as matérias</option>`,
        `<option value="geral" ${studyVideosSubject === 'geral' ? 'selected' : ''}>Geral</option>`,
        ...(state.subjects || []).map(s =>
          `<option value="${escapeHTML(s.id)}" ${studyVideosSubject === s.id ? 'selected' : ''}>${escapeHTML(s.name)}</option>`
        )
      ].join('');

      const filterBtns = [
        { k: 'all', label: `Todos (${allItems.length})` },
        { k: 'unwatched', label: 'Para assistir' },
        { k: 'watched', label: 'Assistidos' },
      ].map(f => {
        const active = studyVideosFilter === f.k;
        return `<button type="button" onclick="setStudyVideosFilter('${f.k}')"
          class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${active ? 'bg-teal-600 text-white' : 'text-muted hover:text-teal-400'}">${f.label}</button>`;
      }).join('');

      const playerHtml = activeStudyVideoPlayer ? `
        <div class="p-3.5 rounded-2xl surface-subtle space-y-2.5 border" style="border-color: var(--border-subtle);">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-teal-600/15 text-teal-500 shrink-0">${escapeHTML(activeStudyVideoPlayer.badge)}</span>
              <p class="text-xs font-extrabold truncate">${escapeHTML(activeStudyVideoPlayer.title)}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${activeStudyVideoPlayer.watchUrl ? `
                <a href="${escapeHTML(activeStudyVideoPlayer.watchUrl)}" target="_blank" rel="noopener noreferrer"
                  class="px-2.5 py-1 rounded-lg text-[11px] font-bold surface-card text-sky-500 hover:underline">
                  Abrir no YouTube ↗
                </a>` : ''}
              <button type="button" onclick="closeStudyVideoPlayer()" class="px-2.5 py-1 rounded-lg text-[11px] font-bold surface-card text-muted hover:text-rose-400 transition">
                Fechar player
              </button>
            </div>
          </div>
          ${activeStudyVideoPlayer.kind === 'offline' ? `
            <video id="study-inline-video-el" controls playsinline class="w-full max-h-[380px] rounded-xl bg-black" src="${escapeHTML(activeStudyVideoPlayer.src)}"></video>
          ` : `
            <iframe class="w-full aspect-video rounded-xl bg-black border-0" src="${escapeHTML(activeStudyVideoPlayer.src)}"
              title="${escapeHTML(activeStudyVideoPlayer.title)}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
          `}
        </div>
      ` : '';

      const rowsHtml = filtered.length ? `
        <div class="divide-y rounded-2xl surface-subtle overflow-hidden border" style="border-color: var(--border-subtle);">
          ${filtered.map(item => {
            const isOffline = item.kind === 'offline';
            const ytId = !isOffline ? extractYoutubeVideoId(item.url) : '';
            const badge = isOffline ? 'OFFLINE' : getVideoLinkBadge(item.url);
            const subjName = getStudyVideoSubjectName(item.subjectKey);
            const domainText = !isOffline ? (() => {
              try { return new URL(item.url).hostname.replace(/^www\./i, ''); } catch (e) { return ''; }
            })() : formatStudyFileSize(item.size);
            const toggleFn = isOffline
              ? `toggleOfflineVideoWatched('${escapeHTML(item.id)}')`
              : `toggleSavedVideoWatched('${escapeHTML(item.id)}')`;
            const removeFn = isOffline
              ? `removeOfflineStudyVideo('${escapeHTML(item.id)}')`
              : `removeSavedVideo('${escapeHTML(item.id)}')`;
            return `
              <div class="px-3.5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <button type="button" onclick="${toggleFn}" title="${item.watched ? 'Marcar como não assistido' : 'Marcar como assistido'}"
                    class="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${item.watched ? 'bg-emerald-600 border-emerald-600 text-white' : 'surface-card hover:border-teal-500'}"
                    style="${item.watched ? '' : 'border-color: var(--border-subtle);'}">
                    ${item.watched ? '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>' : ''}
                  </button>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${isOffline ? 'bg-emerald-600/15 text-emerald-500' : 'bg-teal-600/15 text-teal-500'}">${badge}</span>
                      <p class="text-xs font-bold truncate ${item.watched ? 'line-through text-muted' : ''}">${escapeHTML(item.title)}</p>
                    </div>
                    <p class="text-[11px] text-muted truncate mt-0.5">${escapeHTML(subjName)}${domainText ? ` · ${escapeHTML(domainText)}` : ''}</p>
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${isOffline ? `
                    <button type="button" onclick="playOfflineStudyVideo('${escapeHTML(item.id)}')"
                      class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition">Assistir</button>
                    <button type="button" onclick="downloadOfflineStudyVideo('${escapeHTML(item.id)}')"
                      class="px-2 py-1 rounded-lg text-[11px] font-bold surface-card text-muted hover:text-teal-400 transition">Baixar</button>
                  ` : `
                    ${ytId ? `
                      <button type="button" onclick="playYoutubeSavedVideo('${escapeHTML(item.id)}')"
                        class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition">Assistir</button>
                    ` : ''}
                    <a href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer"
                      class="px-2.5 py-1 rounded-lg text-[11px] font-bold surface-card text-sky-500 hover:underline">Abrir ↗</a>
                  `}
                  <button type="button" onclick="${removeFn}" aria-label="Remover vídeo"
                    class="px-2 py-1 rounded-lg text-[11px] font-bold text-muted hover:text-rose-400 transition">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="p-6 rounded-2xl surface-subtle text-center space-y-1">
          <p class="text-xs font-bold">Nenhum vídeo salvo ${studyVideosFilter !== 'all' || studyVideosSubject !== 'all' ? 'neste filtro' : 'ainda'}</p>
          <p class="text-[11px] text-muted">Cole um link do YouTube/Khan Academy acima, salve direto de <strong>Vídeos &amp; Pesquisa</strong> ou importe um vídeo MP4/WebM offline neste aparelho — sem precisar do Google Drive.</p>
        </div>
      `;

      return `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="inline-flex p-1 rounded-xl surface-subtle gap-1">${filterBtns}</div>
            <select onchange="setStudyVideosSubject(this.value)" aria-label="Filtrar vídeos por matéria"
              class="px-3 py-1.5 rounded-xl text-xs font-semibold surface-subtle outline-none focus:ring-2 focus:ring-teal-500 max-w-[220px]">
              ${subjectOptions}
            </select>
          </div>

          <div class="p-3.5 rounded-2xl surface-subtle space-y-2.5 border" style="border-color: var(--border-subtle);">
            <form onsubmit="addManualVideoFromForm(event)" class="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input id="study-video-url-input" type="url" required
                placeholder="Cole o link do vídeo (YouTube, Vimeo, Khan Academy...)"
                class="sm:col-span-6 px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
              <input id="study-video-title-input" type="text"
                placeholder="Título (opcional)"
                class="sm:col-span-4 px-3 py-2 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500" />
              <button type="submit"
                class="sm:col-span-2 px-3 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap">
                Salvar link
              </button>
            </form>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style="border-color: var(--border-subtle);">
              <p class="text-[11px] text-muted">Prefere guardar o arquivo de vídeo sem depender do Google Drive?</p>
              <label class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold surface-card text-emerald-500 hover:border-emerald-500/50 border cursor-pointer transition whitespace-nowrap" style="border-color: var(--border-subtle);">
                + Salvar vídeo offline (MP4/WebM)
                <input id="study-offline-video-input" type="file" accept="video/*,.mp4,.webm,.mov,.m4v,.mkv" multiple class="hidden" onchange="handleOfflineVideoUpload(this)" />
              </label>
            </div>
          </div>

          ${playerHtml}
          ${rowsHtml}
        </div>
      `;
    }

    function renderStudyPomodoroSubTabHTML() {
      const mins = String(Math.floor(studyPomodoroLeftSec / 60)).padStart(2, '0');
      const secs = String(studyPomodoroLeftSec % 60).padStart(2, '0');
      const pct = studyPomodoroTotalSec > 0
        ? Math.min(100, Math.max(0, Math.round(((studyPomodoroTotalSec - studyPomodoroLeftSec) / studyPomodoroTotalSec) * 100)))
        : 0;
      const subjectOptions = [
        `<option value="geral" ${studyPomodoroSubject === 'geral' ? 'selected' : ''}>Estudo geral</option>`,
        ...(state.subjects || []).map(s =>
          `<option value="${escapeHTML(s.id)}" ${studyPomodoroSubject === s.id ? 'selected' : ''}>${escapeHTML(s.name)}</option>`
        )
      ].join('');
      const presets = [
        { m: 25, label: 'Foco (25 min)' },
        { m: 5, label: 'Pausa curta (5 min)' },
        { m: 50, label: 'Estudo longo (50 min)' },
        { m: 10, label: 'Pausa longa (10 min)' }
      ].map(p => {
        const active = studyPomodoroTotalSec === p.m * 60;
        return `<button type="button" onclick="setStudyPomodoroPreset(${p.m}, '${p.label}')"
          class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${active ? 'bg-teal-600 text-white shadow-sm' : 'surface-card text-muted hover:text-teal-400'}">${p.label}</button>`;
      }).join('');

      return `
        <div class="p-5 rounded-2xl surface-subtle space-y-4 border" style="border-color: var(--border-subtle);">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1.5">${presets}</div>
            <span class="text-xs font-mono text-muted tabular-nums">${studyPomodoroCyclesToday} ciclo(s) concluído(s) hoje</span>
          </div>

          <div class="py-4 text-center space-y-3">
            <p class="text-xs font-bold text-teal-500 uppercase tracking-wider">${escapeHTML(studyPomodoroModeLabel)}</p>
            <div id="study-pomodoro-clock" class="text-5xl sm:text-6xl font-mono font-extrabold tracking-tight tabular-nums">${mins}:${secs}</div>
            <div class="max-w-sm mx-auto w-full h-2 rounded-full bg-slate-500/15 overflow-hidden">
              <div id="study-pomodoro-progress" class="h-full rounded-full bg-teal-500 transition-all" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t" style="border-color: var(--border-subtle);">
            <div class="w-full sm:w-auto flex items-center gap-2">
              <span class="text-xs text-muted font-semibold shrink-0">Matéria:</span>
              <select onchange="setStudyPomodoroSubject(this.value)" aria-label="Matéria em foco no Pomodoro"
                class="flex-1 sm:w-56 px-3 py-2 rounded-xl text-xs font-semibold surface-card outline-none focus:ring-2 focus:ring-teal-500">
                ${subjectOptions}
              </select>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="toggleStudyPomodoroRunning()"
                class="px-5 py-2 rounded-xl text-xs font-extrabold ${studyPomodoroRunning ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-teal-600 hover:bg-teal-500 text-white'} transition">
                ${studyPomodoroRunning ? 'Pausar' : (studyPomodoroLeftSec < studyPomodoroTotalSec ? 'Continuar' : 'Iniciar foco')}
              </button>
              <button type="button" onclick="resetStudyPomodoro()"
                class="px-3.5 py-2 rounded-xl text-xs font-bold surface-card text-muted hover:text-[var(--text-main)] transition">
                Reiniciar
              </button>
            </div>
          </div>
        </div>
      `;
    }

    function renderToolStudyAiHTML() {
      const savedVideosTotal = (Array.isArray(state.savedVideos) ? state.savedVideos.length : 0) + (Array.isArray(studyOfflineVideosMeta) ? studyOfflineVideosMeta.length : 0);
      const pomoMins = String(Math.floor(studyPomodoroLeftSec / 60)).padStart(2, '0');
      const pomoSecs = String(studyPomodoroLeftSec % 60).padStart(2, '0');
      const flashcardsTotal = Array.isArray(state.flashcards) ? state.flashcards.length : 0;
      const tabs = [
        { k: 'reader', label: 'Explicar & Resumir' },
        { k: 'flashcards', label: flashcardsTotal > 0 ? `Flashcards (${flashcardsTotal})` : 'Flashcards' },
        { k: 'pomodoro', label: studyPomodoroRunning ? `Pomodoro (${pomoMins}:${pomoSecs})` : 'Pomodoro (Foco)' },
        { k: 'books', label: 'Livros (ABNT)' },
        { k: 'search', label: 'Vídeos & Pesquisa' },
        { k: 'videos', label: savedVideosTotal > 0 ? `Meus Vídeos (${savedVideosTotal})` : 'Meus Vídeos' },
      ].map(t => {
        const active = studyAiSubTab === t.k;
        return `<button type="button" onclick="setStudyAiSubTab('${t.k}')"
          class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${active ? 'bg-teal-600 text-white shadow-sm' : 'text-muted hover:text-teal-400'}">${t.label}</button>`;
      }).join('');

      let contentHtml = '';

      if (studyAiSubTab === 'pomodoro') {
        contentHtml = renderStudyPomodoroSubTabHTML();
      } else if (studyAiSubTab === 'flashcards') {
        contentHtml = renderStudyFlashcardsSubTabHTML();
      } else if (studyAiSubTab === 'reader') {
        const modes = [
          { k: 'study_qa', label: 'Explicar matéria / guia' },
          { k: 'summarize', label: 'Resumir texto / edital' },
          { k: 'document_ai', label: 'Ler PDF' },
          { k: 'vision_ocr', label: 'Ler foto (OCR)' },
        ].map(m => {
          const active = studyAiMode === m.k;
          return `<button type="button" onclick="setStudyAiMode('${m.k}')"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${active ? 'surface-card text-teal-500 border border-teal-500/40' : 'text-muted hover:text-teal-400'}">${m.label}</button>`;
        }).join('');

        const studyLinksHtml = (studyAiResult && Array.isArray(studyAiResult.studyLinks) && studyAiResult.studyLinks.length) ? `
          <div class="flex flex-wrap gap-1.5 pt-2 border-t" style="border-color: var(--border-subtle);">
            ${studyAiResult.studyLinks.map(lk => {
              if (lk.action === 'videos') {
                return `<button type="button" onclick="openStudyVideosFromTopic('${escapeHTML(String(lk.query || '').replace(/'/g, ''))}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card text-teal-500 hover:border-teal-500/40 border transition" style="border-color: var(--border-subtle);">${escapeHTML(lk.label)}</button>`;
              }
              if (lk.action === 'pomodoro') {
                return `<button type="button" onclick="startStudyPomodoroForTopic('${escapeHTML(String(lk.query || '').replace(/'/g, ''))}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card text-amber-500 hover:border-amber-500/40 border transition" style="border-color: var(--border-subtle);">${escapeHTML(lk.label)}</button>`;
              }
              if (lk.url) {
                return `<a href="${escapeHTML(lk.url)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold surface-card text-sky-500 hover:underline">${escapeHTML(lk.label)}</a>`;
              }
              return '';
            }).join('')}
          </div>
        ` : '';

        const resultHtml = studyAiResult ? `
          <div class="p-4 rounded-2xl surface-subtle space-y-3 border" style="border-color: var(--border-subtle);">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h4 class="text-sm font-extrabold">${escapeHTML(studyAiResult.title || 'Resultado')}</h4>
              <div class="flex flex-wrap gap-1.5">
                ${studyAiResult.even3Code ? `
                  <button type="button" onclick="addStudyAiEven3Code()" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600/15 text-emerald-500 hover:bg-emerald-600/25 transition">
                    + Even3 (${escapeHTML(studyAiResult.even3Code)})
                  </button>` : ''}
                <button type="button" onclick="generateFlashcardsFromCurrentStudyResult()" class="px-2.5 py-1 rounded-lg text-[11px] font-bold surface-card text-amber-500 hover:border-amber-500/40 border transition" style="border-color: var(--border-subtle);">
                  + Criar Flashcards
                </button>
                <button type="button" onclick="saveStudyAiResultToNotes()" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition">
                  + Salvar no Caderno
                </button>
              </div>
            </div>
            <p class="text-xs leading-relaxed whitespace-pre-line">${escapeHTML(studyAiResult.summary || '')}</p>
            ${(studyAiResult.keyPoints || []).length ? `
              <ul class="space-y-1.5 text-xs text-muted list-disc pl-4">
                ${studyAiResult.keyPoints.map(pt => `<li>${escapeHTML(pt)}</li>`).join('')}
              </ul>` : ''}
            ${studyLinksHtml}
            ${(studyAiResult.deadlines || []).length ? `
              <div class="pt-2 border-t space-y-1.5" style="border-color: var(--border-subtle);">
                <p class="text-[11px] font-extrabold text-amber-500">Datas e prazos encontrados</p>
                ${studyAiResult.deadlines.map((d, i) => `
                  <div class="flex items-center justify-between gap-2 text-xs surface-card px-3 py-2 rounded-xl">
                    <span class="min-w-0 truncate"><strong>${escapeHTML(d.title)}</strong>${d.dateISO ? ` · <span class="font-mono text-[11px] text-muted">${escapeHTML(d.dateISO)}</span>` : ''}</span>
                    <button type="button" onclick="addStudyAiDeadlineToToday(${i})" class="px-2 py-1 rounded-lg text-[11px] font-bold text-teal-500 hover:underline shrink-0">+ Modo Hoje</button>
                  </div>
                `).join('')}
              </div>` : ''}
            ${studyAiResult.extractedText ? `
              <details class="pt-1 text-xs">
                <summary class="cursor-pointer font-bold text-muted hover:text-teal-400">Ver texto extraído (OCR / PDF)</summary>
                <pre class="mt-2 p-3 rounded-xl surface-card text-[11px] whitespace-pre-wrap break-words font-sans leading-relaxed">${escapeHTML(studyAiResult.extractedText)}</pre>
              </details>` : ''}
          </div>
        ` : '';

        const hasGeminiKey = Boolean(getLocalGeminiApiKey());
        const quickSubjChips = (state.subjects || []).slice(0, 6).map(s =>
          `<button type="button" onclick="openStudyForSubject('${escapeHTML(s.id)}')" class="px-2.5 py-1 rounded-lg text-[11px] font-medium surface-card hover:text-teal-400 transition truncate max-w-[180px]">${escapeHTML(s.name)}</button>`
        ).join('');

        contentHtml = `
          <form onsubmit="runStudyAiAnalyze(event)" class="p-4 rounded-2xl surface-subtle space-y-3 border" style="border-color: var(--border-subtle);">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1.5">${modes}</div>
              <button type="button" onclick="toggleStudyAiKeyPanel()"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${hasGeminiKey ? 'bg-emerald-500/15 text-emerald-500' : 'surface-card text-muted hover:text-teal-400'}">
                ${hasGeminiKey ? 'Gemini ativo ✓' : 'Chave Gemini (opcional)'}
              </button>
            </div>
            ${studyAiKeyPanelOpen ? `
              <div class="p-3 rounded-xl surface-card space-y-2 border text-xs" style="border-color: var(--border-subtle);">
                <p class="text-[11px] text-muted leading-relaxed">
                  <strong>Sem chave:</strong> o Radar gera guias de estudo reais (Wikipédia + Google Books), resume textos, lê PDFs de até 25 MB e faz OCR de fotos no navegador.
                  <strong>Com chave gratuita do Google AI Studio:</strong> ativa também respostas generativas com Gemini. A chave fica salva <strong>apenas neste aparelho</strong>.
                </p>
                <div class="flex flex-col sm:flex-row gap-2">
                  <input id="study-ai-gemini-key-input" type="password" autocomplete="off"
                    value="${escapeHTML(getLocalGeminiApiKey())}"
                    placeholder="Cole sua API Key do Google AI Studio (AIza...)"
                    class="flex-1 px-3 py-1.5 rounded-lg text-xs surface-subtle outline-none focus:ring-2 focus:ring-teal-500 font-mono" />
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="saveLocalGeminiApiKeyFromUI()" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white transition">Salvar local</button>
                    ${hasGeminiKey ? `<button type="button" onclick="clearLocalGeminiApiKey()" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-400 hover:underline">Remover</button>` : ''}
                  </div>
                </div>
              </div>
            ` : ''}
            ${quickSubjChips ? `<div class="flex flex-wrap items-center gap-1.5"><span class="text-[11px] text-muted font-medium">Estudar rápido:</span>${quickSubjChips}</div>` : ''}
            <textarea id="study-ai-input" rows="3" oninput="studyAiTextDraft=this.value"
              placeholder="Digite qualquer matéria ou assunto para aprender (ex.: Leis de Newton, Funções de 2º grau), cole um edital/texto ou anexe foto/PDF..."
              class="w-full px-3 py-2.5 rounded-xl text-xs surface-card outline-none focus:ring-2 focus:ring-teal-500">${escapeHTML(studyAiTextDraft)}</textarea>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <label class="px-3 py-1.5 rounded-xl text-xs font-bold surface-card hover:border-teal-500/50 cursor-pointer transition whitespace-nowrap">
                  Anexar foto ou PDF
                  <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" class="hidden" onchange="handleStudyAiFileSelect(this)" />
                </label>
                ${studyAiFileMeta ? `
                  <span class="text-[11px] text-muted truncate max-w-[200px]">${escapeHTML(studyAiFileMeta.name)} (${studyAiFileMeta.sizeKb} KB)</span>
                  <button type="button" onclick="clearStudyAiFile()" class="text-[11px] font-bold text-rose-400 hover:underline">Remover</button>
                ` : '<span class="text-[11px] text-muted">Opcional · PDF até 25 MB ou Foto (OCR)</span>'}
              </div>
              <button id="study-ai-submit-btn" type="submit" ${studyAiLoading ? 'disabled' : ''}
                class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition disabled:opacity-60">
                ${studyAiLoading ? escapeHTML(studyAiLoadingStatus || 'Analisando...') : (hasGeminiKey ? 'Estudar com Gemini' : 'Gerar Guia / Resumir')}
              </button>
            </div>
            ${studyAiError ? `<p class="text-xs font-bold text-rose-400">${escapeHTML(studyAiError)}</p>` : ''}
          </form>
          ${resultHtml}
        `;
      } else if (studyAiSubTab === 'books') {
        contentHtml = `
          <form onsubmit="runStudyBooksSearch(event)" class="flex gap-2">
            <input id="study-books-input" type="text" value="${escapeHTML(studyBooksQuery)}"
              placeholder="Buscar livro, autor ou matéria (ex.: Algoritmos, Cálculo, Redes)..."
              class="flex-1 px-3.5 py-2.5 rounded-xl text-xs surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
            <button type="submit" ${studyBooksLoading ? 'disabled' : ''}
              class="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap disabled:opacity-60">
              ${studyBooksLoading ? 'Buscando...' : 'Buscar'}
            </button>
          </form>
          ${studyBooksError ? `<p class="text-xs font-bold text-rose-400">${escapeHTML(studyBooksError)}</p>` : ''}
          ${studyBooksResults.length ? `
            <div class="divide-y rounded-2xl surface-subtle overflow-hidden" style="border-color: var(--border-subtle);">
              ${studyBooksResults.map((b, i) => `
                <div class="p-3.5 flex items-start gap-3">
                  ${b.thumbnail ? `<img src="${escapeHTML(b.thumbnail)}" alt="${escapeHTML(b.title)}" class="w-11 h-16 rounded-lg object-cover shrink-0 surface-card" loading="lazy" />` : ''}
                  <div class="min-w-0 flex-1 space-y-1">
                    <p class="text-xs font-extrabold leading-snug">${escapeHTML(b.title)}</p>
                    <p class="text-[11px] text-muted">${escapeHTML((b.authors || []).join(', ') || 'Autor não informado')}${b.publishedDate ? ` · ${escapeHTML(b.publishedDate.slice(0, 4))}` : ''}</p>
                    ${b.description ? `<p class="text-[11px] text-muted line-clamp-2">${escapeHTML(b.description)}</p>` : ''}
                    <div class="flex flex-wrap gap-1.5 pt-1">
                      <button type="button" onclick="copyBookAbnt(${i})" class="px-2.5 py-1 rounded-lg text-[11px] font-bold surface-card hover:text-teal-400 transition">Copiar ABNT</button>
                      <button type="button" onclick="saveBookToNotes(${i})" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-600/15 text-teal-500 hover:bg-teal-600/25 transition">+ Caderno</button>
                      ${b.previewLink ? `<a href="${escapeHTML(b.previewLink)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg text-[11px] font-bold surface-card text-sky-500 hover:underline">Abrir ↗</a>` : ''}
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="p-6 rounded-2xl surface-subtle text-center text-xs text-muted">
              Pesquise livros da bibliografia das suas disciplinas no Google Books e copie a referência ABNT com 1 clique.
            </div>
          `}
        `;
      } else if (studyAiSubTab === 'videos') {
        contentHtml = renderStudyVideosSubTabHTML();
      } else {
        contentHtml = `
          <form onsubmit="runStudyWebSearch(event)" class="space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex p-1 rounded-xl surface-subtle gap-1">
                <button type="button" onclick="setStudySearchScope('youtube')"
                  class="px-3 py-1 rounded-lg text-[11px] font-bold transition ${studySearchScope === 'youtube' ? 'bg-teal-600 text-white' : 'text-muted hover:text-teal-400'}">
                  Videoaulas (YouTube)
                </button>
                <button type="button" onclick="setStudySearchScope('academic')"
                  class="px-3 py-1 rounded-lg text-[11px] font-bold transition ${studySearchScope === 'academic' ? 'bg-teal-600 text-white' : 'text-muted hover:text-teal-400'}">
                  Busca Acadêmica
                </button>
              </div>
            </div>
            <div class="flex gap-2">
              <input id="study-search-input" type="text" value="${escapeHTML(studySearchQuery)}"
                placeholder="${studySearchScope === 'youtube' ? 'Ex.: Derivadas cálculo 1, ponteiros em C, SQL joins...' : 'Ex.: Norma ABNT citações, redes TCP/IP, edital IFMG...'}"
                class="flex-1 px-3.5 py-2.5 rounded-xl text-xs surface-subtle outline-none focus:ring-2 focus:ring-teal-500" />
              <button type="submit" ${studySearchLoading ? 'disabled' : ''}
                class="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white transition whitespace-nowrap disabled:opacity-60">
                ${studySearchLoading ? 'Buscando...' : 'Pesquisar'}
              </button>
            </div>
          </form>
          ${studySearchError ? `<p class="text-xs font-bold text-rose-400">${escapeHTML(studySearchError)}</p>` : ''}
          ${studySearchResult ? `
            <div class="p-4 rounded-2xl surface-subtle space-y-3 border" style="border-color: var(--border-subtle);">
              ${studySearchResult.summary ? `<div class="text-xs leading-relaxed whitespace-pre-wrap">${escapeHTML(studySearchResult.summary)}</div>` : ''}
              ${(studySearchResult.sources || []).length ? `
                <div class="space-y-1.5 pt-2 border-t" style="border-color: var(--border-subtle);">
                  <p class="text-[11px] font-extrabold text-muted">Links encontrados</p>
                  ${studySearchResult.sources.map((s, i) => {
                    const isVideo = studySearchScope === 'youtube' || isLikelyVideoUrl(s.url);
                    return `
                    <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl surface-card text-xs">
                      <a href="${escapeHTML(s.url)}" target="_blank" rel="noopener noreferrer" class="min-w-0 truncate font-semibold text-sky-500 hover:underline">
                        ${escapeHTML(s.title || s.url)} ↗
                      </a>
                      ${isVideo
                        ? `<button type="button" onclick="saveSearchSourceToVideos(${i})" class="px-2 py-1 rounded-lg text-[11px] font-bold text-teal-500 hover:underline shrink-0">+ Meus Vídeos</button>`
                        : `<button type="button" onclick="saveSearchSourceToNotes(${i})" class="px-2 py-1 rounded-lg text-[11px] font-bold text-teal-500 hover:underline shrink-0">+ Caderno</button>`}
                    </div>
                  `;
                  }).join('')}
                </div>` : ''}
            </div>
          ` : `
            <div class="p-6 rounded-2xl surface-subtle text-center text-xs text-muted">
              Encontre videoaulas no YouTube (salve na aba <strong>Meus Vídeos</strong>) ou fontes acadêmicas confiáveis para o Caderno.
            </div>
          `}
        `;
      }

      return `
        <div class="flex items-center gap-1 p-1 rounded-xl surface-subtle w-fit max-w-full overflow-x-auto no-scrollbar">
          ${tabs}
        </div>
        ${contentHtml}
      `;
    }

    function handleIncomingPwaShareTarget() {
      let params;
      try {
        params = new URLSearchParams(location.search);
      } catch (_) {
        return false;
      }
      const toolParam = params.get('tool');
      const sTitle = String(params.get('shared_title') || '').trim();
      const sText = String(params.get('shared_text') || '').trim();
      const sUrl = String(params.get('shared_url') || '').trim();

      if (!sTitle && !sText && !sUrl) {
        if (toolParam && TOOL_PANEL_META[toolParam]) {
          openToolPanel(toolParam);
          return true;
        }
        return false;
      }

      try {
        const cleanUrl = location.pathname + (location.hash || '');
        history.replaceState(null, '', cleanUrl);
      } catch (_) {}

      const urlMatch = (sUrl + ' ' + sText).match(/https?:\/\/[^\s"'<>]+/i);
      const foundUrl = urlMatch ? normalizeSafeExternalUrl(urlMatch[0]) : '';
      const label = (sTitle || sText.replace(/https?:\/\/[^\s]+/gi, '').trim() || 'Conteúdo compartilhado').slice(0, 120);

      if (foundUrl && (isLikelyVideoUrl(foundUrl) || Boolean(extractYoutubeVideoId(foundUrl)))) {
        saveVideoLinkItem(label, foundUrl, 'geral');
        studyAiSubTab = 'videos';
        openToolPanel('study-ai');
        return true;
      }

      if (foundUrl) {
        saveStudyNoteEntry('', sText && sText !== foundUrl ? sText : '', foundUrl, label);
        selectedNoteSubjectKey = 'geral';
        openToolPanel('notes');
        return true;
      }

      const combinedText = [sTitle, sText].filter(Boolean).join('\n').trim();
      if (combinedText) {
        studyAiTextDraft = combinedText.slice(0, 8000);
        studyAiSubTab = 'reader';
        studyAiMode = 'summarize';
        openToolPanel('study-ai');
        showToast('Texto recebido no Estudos & IA — clique em Resumir!', 'info');
        return true;
      }
      return false;
    }

    window.addEventListener('DOMContentLoaded', () => {
      if (/(iphone|ipad|ipod)/i.test(navigator.userAgent) && !window.navigator.standalone) {
        const btn = document.getElementById('pwa-install-btn');
        if (btn) {
          btn.classList.remove('hidden');
          btn.classList.add('inline-flex');
        }
      }
      if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
        let refreshingForSw = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshingForSw) return;
          refreshingForSw = true;
          location.reload();
        });
        navigator.serviceWorker.register('./sw.js').then(reg => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            showPwaUpdateBanner(reg.waiting);
          }
          reg.addEventListener('updatefound', () => {
            const nextWorker = reg.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener('statechange', () => {
              if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
                showPwaUpdateBanner(nextWorker);
              }
            });
          });
        }).catch(() => {});
        navigator.serviceWorker.addEventListener('message', ev => {
          if (ev.data && ev.data.type === 'RADAR_OPEN_TAB' && ev.data.tab) {
            switchTab(ev.data.tab);
          } else if (ev.data && ev.data.type === 'RADAR_BG_CHECK') {
            runSilentBackgroundCheck(false);
          }
        });
      }
      document.addEventListener('keydown', ev => {
        const key = String(ev.key || '').toLowerCase();
        if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && key === 'k') {
          ev.preventDefault();
          openGlobalSearchModal();
          return;
        }
        if (ev.altKey && !ev.ctrlKey && !ev.metaKey && key === 'n') {
          const tag = (document.activeElement?.tagName || '').toLowerCase();
          if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
            ev.preventDefault();
            openQuickAddModal('task');
            return;
          }
        }
        if (key === 'escape') {
          ['modal-global-search', 'modal-quick-add'].forEach(mid => {
            const el = document.getElementById(mid);
            if (el && !el.classList.contains('hidden')) closeModal(mid);
          });
          return;
        }
        if (ev.altKey && !ev.ctrlKey && !ev.metaKey && key === 'p') {
          const tag = (document.activeElement?.tagName || '').toLowerCase();
          if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
            ev.preventDefault();
            togglePrivacyMode();
          }
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          acquireWakeLockIfWanted();
          syncSessionIndicators();
          checkDailyDueReminders();
          checkWeeklySundayDigest();
          checkUpcomingClassAlerts();
          runSilentBackgroundCheck(false);
          renderOverviewScheduleStrip();
          if (state.activeTab === 'schedule') renderScheduleTab();
        }
      });
      setInterval(() => {
        checkDailyDueReminders();
        checkWeeklySundayDigest();
        if ((state.schedule || []).length > 0) {
          checkUpcomingClassAlerts();
          if (document.visibilityState === 'visible') {
            renderOverviewScheduleStrip();
            if (state.activeTab === 'schedule') renderScheduleTab();
          }
        }
      }, 60 * 1000);
      syncSessionIndicators();
      setupBackgroundCheckTimer();
      const urlTabParam = (() => {
        try { return new URLSearchParams(location.search).get('tab'); } catch (_) { return null; }
      })();
      const initialTab = MAIN_TAB_ORDER.includes(urlTabParam) ? urlTabParam : (state.activeTab || 'overview');
      switchTab(initialTab, { forceRender: true });
      setupOfficialSuapAuthorization();
      handleIncomingPwaShareTarget();
      checkUrlHashClassPackage();
      initTabSwipeNavigation();
      initMobileBottomSheetDrag();
      initPullToRefresh();
      initMobileKeyboardDismissOnScroll();
      initLongPressCopy();
      initOfflineAndPwaUpdateWatchers();
      setTimeout(() => {
        checkDailyDueReminders();
        checkWeeklySundayDigest();
        checkUpcomingClassAlerts();
      }, 1200);
      if (getSessionToken('suap') || getSessionToken('ava')) {
        setTimeout(() => runSilentBackgroundCheck(false), 1600);
      }
      // Carrega índice de arquivos offline salvos no caderno e biblioteca de vídeos
      loadStudyFilesIndex().catch(() => {});
      loadStudyVideosIndex().catch(() => {});
      // LGPD Local-First: só carrega o SDK do Firebase automaticamente se o estudante optou por ativar o Sync Google
      if (/^https?:$/i.test(location.protocol) && SafeStorage.get(CLOUD_SYNC_OPTIN_KEY) === '1') {
        ensureFirebaseAuth()
          .then(() => {
            if (getNotificationPermissionState() === 'granted') {
              ensureFirebaseMessaging().catch(() => {});
            }
          })
          .catch(() => {});
      }
    });


// Recebe apenas avaliações. Nenhum dado é aplicado sem revisão no Radar.
const gradeInbox = (()=>{
  const el=id=>document.getElementById(id);
  const root=el('radar-grades-inbox');
  const list=el('rg-list'), note=el('rg-note');
  let groups=[];
  const key=s=>normalizeText(cleanIfmgDisciplineName(s)).replace(/\s+/g,' ').trim();
  function decode(data){
    if(data?.version!==1||!Array.isArray(data.groups)||!data.groups.length||data.groups.length>160)throw Error('Arquivo incompatível ou sem avaliações.');
    const points=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
    return data.groups.map(g=>{
      if(!Array.isArray(g?.items)||!g.items.length||g.items.length>40)throw Error('Cada tabela deve ter de 1 a 40 avaliações.');
      const name=typeof g.name==='string'?g.name.trim().slice(0,160):'';
      const code=/^\d{2,12}$/.test(g.code)?String(g.code):'';
      const matches=state.subjects.filter(s=>code&&s.meta?.codigoDiario?String(s.meta.codigoDiario)===code:name&&key(name)===key(s.name));
      const subject=matches.length===1?matches[0].id:'';
      const stage=Number.isInteger(g.stage)&&g.stage>0&&g.stage<=state.config.stages?g.stage:0;
      const items=g.items.map(x=>{
        if(typeof x?.title!=='string'||!x.title.trim()||!points(x.max)||x.max===0||!(x.nota===null||points(x.nota)))throw Error('Uma das avaliações tem nome ou pontuação inválida.');
        return {title:x.title.trim().slice(0,140),max:round2(x.max),nota:x.nota===null?null:round2(x.nota)};
      });
      return {name,code,subject,stage,items,included:true};
    });
  }
  function plan(group){
    const subj=state.subjects.find(s=>s.id===group.subject);
    const stage=subj?.stages?.[group.stage-1];
    if(!stage||group.stage>state.config.stages)throw Error('Escolha a matéria e a etapa de cada tabela selecionada.');
    const next=[...(stage.items||[])],used=new Set();
    let added=0,updated=0;
    for(const item of group.items){
      const matches=next.map((x,i)=>!used.has(i)&&normalizeText(x.title)===normalizeText(item.title)?i:-1).filter(i=>i>=0);
      const exact=matches.filter(i=>next[i].max===item.max&&next[i].nota===item.nota);
      if(matches.length>1&&!exact.length)throw Error('Há atividades com o mesmo nome em '+subj.name+'. Confira os lançamentos manualmente.');
      const i=exact[0]??matches[0];
      if(i===undefined){
        used.add(next.length);next.push({...item,id:uid(),peso:item.max,sigla:'',tipo:'',data:''});added++;
      }else{
        used.add(i);
        const prev=next[i],nota=item.nota??prev.nota;
        if(prev.max!==item.max||nota!==prev.nota){
          next[i]={...prev,max:item.max,peso:item.max,nota};updated++;
        }
      }
    }
    if(next.length>40)throw Error('O limite de 40 atividades por etapa seria ultrapassado em '+subj.name+'.');
    return {stage,next,added,updated,subj,idx:group.stage-1};
  }
  function review(){
    const chosen=groups.filter(g=>g.included);
    if(!chosen.length)throw Error('Selecione pelo menos uma tabela.');
    const seen=new Set();
    return chosen.map(g=>{
      const p=plan(g);
      if(seen.has(p.stage))throw Error('Duas tabelas apontam para a mesma matéria e etapa. Revise ou desmarque uma delas.');
      seen.add(p.stage);return p;
    });
  }
  function update(){
    const btn=el('rg-save');
    btn.disabled=true;
    if(!groups.length){note.textContent='';return}
    try{
      const plans=review();
      const added=plans.reduce((n,p)=>n+p.added,0),updated=plans.reduce((n,p)=>n+p.updated,0);
      note.textContent=plans.length+' etapa(s) · '+added+' nova(s) · '+updated+' alteração(ões)'+(!added&&!updated?' · Tudo já está atualizado.':'');
      btn.disabled=!(added+updated);
    }catch(e){note.textContent=e.message}
  }
  function draw(){
    const subjects=state.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    list.innerHTML=groups.map((g,i)=>{
      const data=g.items.map(item=>({item,dist:analyzeItemDistribution(item)}));
      const rows=data.map(({item,dist})=>gradeCells(item.title,dist.notaVal,dist.maxVal,state.config.meta)).join('');
      const label=escapeHTML(g.name||('Tabela '+(i+1)))+(g.code?' · Diário '+g.code:'');
      return '<section class="rg-group"><label class="rg-group-title"><input type="checkbox" checked data-i="'+i+'" data-field="included"> '+label+'</label>'+
        '<div class="rg-options"><select aria-label="Matéria da tabela '+(i+1)+'" data-i="'+i+'" data-field="subject"><option value="">Escolha a matéria</option>'+
        subjects.map(s=>'<option value="'+escapeHTML(s.id)+'" '+(s.id===g.subject?'selected':'')+'>'+escapeHTML(s.name)+'</option>').join('')+
        '</select><select aria-label="Etapa da tabela '+(i+1)+'" data-i="'+i+'" data-field="stage"><option value="0">Etapa</option>'+
        Array.from({length:state.config.stages},(_,n)=>'<option value="'+(n+1)+'" '+(g.stage===n+1?'selected':'')+'>'+getPeriodName(n,state.config.stages)+'</option>').join('')+
        '</select></div><details '+(groups.length<=3?'open':'')+'><summary>'+g.items.length+' avaliação(ões) · conferir notas</summary>'+gradeTable(data,state.config.meta,rows)+'</details></section>';
    }).join('');
    el('rg-clear').hidden=!groups.length;
    el('rg-save').hidden=!groups.length;
    el('rg-help').open=!groups.length;
    el('rg-review').hidden=!groups.length;
    update();
  }
  list.addEventListener('change',e=>{
    const t=e.target,g=groups[Number(t.dataset.i)],field=t.dataset.field;
    if(!g)return;
    if(field==='included')g.included=t.checked;
    if(field==='subject')g.subject=t.value;
    if(field==='stage')g.stage=Number(t.value);
    update();
  });
  function show(){if(root.classList.contains('hidden'))openModal(root.id)}
  function receive(raw){
    if(typeof raw!=='string'||raw.length>1500000)throw Error('Arquivo muito grande.');
    const data=JSON.parse(raw),decoded=decode(data);
    if(groups.length&&!confirm('Substituir a prévia atual? As notas salvas ficam intactas.'))return;
    groups=decoded;draw();show();
    root.dataset.received=String(data.batch||'').slice(0,64);
    return true;
  }
  window.addEventListener('radar-grades-preview',ev=>{
    try{receive(ev.detail)}catch(e){showToast('Não foi possível abrir a prévia. Confira o arquivo de avaliações.','warn')}
  });
  el('rg-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{if(file.size>1500000)throw Error('Arquivo maior que 1,5 MB.');receive(await file.text())}
    catch(err){note.textContent=err instanceof SyntaxError?'Escolha o arquivo de avaliações da extensão.':err.message}
  };
  el('rg-transfer-preview').onclick=()=>{
    const input=el('rg-transfer-paste');
    const result=el('rg-transfer-status');
    const marker='RADAR-AVALIACOES-V1\n';
    const text=input.value.trim();
    if(!text.startsWith(marker)){
      result.textContent='Cole o conteúdo gerado pelo botão Copiar avaliações do SUAP.';
      return;
    }
    try{
      if(receive(text.slice(marker.length))){
        result.textContent='';
        input.value='';
      }
    }catch(error){
      result.textContent=error instanceof SyntaxError?'Os dados estão incompletos. Copie novamente no SUAP.':error.message;
    }
  };
  el('rg-clear').onclick=()=>{groups=[];delete root.dataset.received;draw()};
  el('rg-save').onclick=()=>{
    let plans;
    try{plans=review()}catch(e){note.textContent=e.message;return}
    if(plans.some(p=>p.updated)&&!confirm('Atualizar as atividades de mesmo nome nas etapas selecionadas? As notas do boletim serão mantidas.'))return;
    const before=plans.map(p=>p.stage.items);
    const prevTime=state.workspaceUpdatedAt,prevCount=state.editsSinceBackup;
    plans.forEach(p=>p.stage.items=p.next);
    state.workspaceUpdatedAt=new Date().toISOString();
    state.editsSinceBackup=Math.min(9999,(Number(prevCount)||0)+1);
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}
    catch{
      plans.forEach((p,i)=>p.stage.items=before[i]);state.workspaceUpdatedAt=prevTime;state.editsSinceBackup=prevCount;
      note.textContent='Não foi possível salvar no navegador. A prévia foi mantida.';return;
    }
    plans.forEach(p=>expandedSuapStageBySubj[p.subj.id]=p.idx);
    const first=plans[0];expandedSuapSubjects.add(first.subj.id);
    groups=[];delete root.dataset.received;draw();closeModal(root.id);
    renderAll();
    if(currentDetailSubjectId&&plans.some(p=>p.subj.id===currentDetailSubjectId))renderSubjectDetailModal();
    scheduleAutoCloudWorkspaceSync();
    showToast('Avaliações salvas. Consulte Detalhar em cada matéria.','success');
  };
  draw();return {show};
})();


const radarMobileTransfer=(()=>{
  const mobileSource="const mobileParser=(()=>{\n  const text=el=>(el?.textContent||'').replace(/\\s+/g,' ').trim();\n  const norm=s=>String(s||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/\\s+/g,' ').trim();\n  const cells=row=>Array.from(row.cells);\n  const val=c=>c?.querySelector('input:not([type=hidden])')?.value?.trim()||text(c);\n  function points(raw){\n    const t=norm(raw).replace(/\\s*(?:pts?\\.?|pontos?)$/,'').trim();\n    if(/^(-+|–|—|pendente|sem nota|nao lancad[ao]|n\\/a)?$/.test(t))return null;\n    if(!/^\\d{1,3}([,.]\\d{1,2})?$/.test(t))return NaN;\n    return Number(t.replace(',','.'));\n  }\n  function period(s){\n    const n=norm(s);\n    const r=/(?:etapa|trimestre|bimestre)\\s*[:\\-]?\\s*([1-4]|iv|iii|ii|i)\\b|\\b([1-4]|iv|iii|ii|i)[ºªoa.]?\\s*(?:etapa|trimestre|bimestre)\\b/.exec(n);\n    const t=r?.[1]||r?.[2];\n    return Number(t)||({i:1,ii:2,iii:3,iv:4})[t]||0;\n  }\n  function headers(row){\n    const names=cells(row).map(c=>norm(text(c)));\n    const find=re=>names.findIndex(n=>re.test(n));\n    let title=find(/^(descricao|atividade|avaliacao|instrumento|nome|titulo)\\b/);\n    if(title<0)title=find(/^(tipo|sigla)$/);\n    let score=find(/^(nota obtida|nota do aluno|nota lancada|pontos obtidos|obtido|nota$|nota\\s*\\()/);\n    let max=find(/^(valor|nota maxima|pontuacao maxima|pontos$|maxim[ao]|valor maximo)\\b/);\n    if(max<0)max=find(/^peso\\b/);\n    return {title,score,max,stage:find(/^(etapa|trimestre|bimestre)$/),subject:find(/^(disciplina|componente curricular|materia)$/),code:find(/^(codigo do diario|diario|cod\\.? diario)$/)};\n  }\n  function context(table){\n    const cap=text(table.caption);\n    if(period(cap))return period(cap);\n    for(let el=table;el&&el.tagName!=='BODY';el=el.parentElement){\n      for(let p=el.previousElementSibling;p;p=p.previousElementSibling){\n        if(p.matches('table')||p.querySelector('table'))break;\n        const s=text(p);\n        if(s.length<=120&&period(s))return period(s);\n        if(p.matches('h1,h2,h3,h4,h5,legend'))break;\n      }\n    }\n    return 0;\n  }\n  function rowSubject(tr,h){\n    const c=cells(tr);\n    let name=text(c[h?.subject]).slice(0,160);\n    let code=text(c[h?.code]).match(/^\\d{2,12}$/)?.[0]||'';\n    if(!name)name=text(c.find(cell=>!cell.querySelector('table')&&/[a-zÀ-ÿ]{3}/i.test(text(cell))&&!/^(detalhar|notas?|ver|avaliacoes|aprovado|cursando|reprovado|em curso)\\b/.test(norm(text(cell))))).slice(0,160);\n    return {name,code};\n  }\n  function read(doc,ctx={}){\n    const groups=[];\n    for(const table of doc.querySelectorAll('table')){\n      if(table.closest('[data-radar-panel]'))continue;\n      let stage=context(table)||ctx.stage||0, h=null, group=null;\n      for(const row of table.rows){\n        const c=cells(row);\n        if(row.querySelector('table'))continue;\n        if(c.length===1 && period(text(row))){stage=period(text(row));group=null;continue}\n        const map=headers(row);\n        if(map.score>=0&&map.max>=0&&map.title>=0){h=map;continue}\n        if(c.length<3||row.closest('tfoot'))continue;\n        if(!h && (c.length!==3||!ctx.detail))continue;\n        const col=h||{title:0,score:1,max:2};\n        if(!c[col.score]||!c[col.max]||!c[col.title])continue;\n        const title=val(c[col.title]).slice(0,140);\n        if(!h && (!/[A-Za-zÀ-ÿ]/.test(title)||!val(c[col.score])))continue;\n        if(!title||/^(total|subtotal|soma|media|nota da etapa|resultado final)\\b/.test(norm(title)))continue;\n        const nota=points(val(c[col.score])),max=points(val(c[col.max]));\n        if(!Number.isFinite(max)||max<=0||max>100||Number.isNaN(nota)||nota>100)continue;\n        const idx=col.stage>=0?period('etapa '+val(c[col.stage]))||period(val(c[col.stage])):stage;\n        const name=col.subject>=0?text(c[col.subject]).slice(0,160):ctx.name||'';\n        const code=col.code>=0?text(c[col.code]).replace(/\\D/g,'').slice(0,12):ctx.code||'';\n        if(!group||group.stage!==idx||group.name!==name||group.code!==code){\n          group={name,code,stage:idx,items:[]};groups.push(group);\n        }\n        group.items.push({title,nota,max});\n      }\n    }\n    return groups;\n  }\n  function links(doc,base){\n    const jobs=new Map();\n    for(const table of doc.querySelectorAll('table')){\n      let cols=null;\n      for(const row of table.rows){\n        const header=headers(row);\n        if(header.subject>=0||header.code>=0){cols=header;continue}\n        if(row.querySelector('table')||row.cells.length<2)continue;\n        for(const a of row.querySelectorAll('a[href]')){\n          const label=norm([text(a),a.title,a.getAttribute('aria-label')].join(' '));\n          if(!/\\b(detalhar|detalhamento|detalhes|ver notas|ver avaliacoes|distribuicao de pontos)\\b/.test(label))continue;\n          const raw=a.getAttribute('href');\n          if(!raw||raw.startsWith('#'))continue;\n          let url;\n          try{url=new URL(raw,base)}catch{continue}\n          if(url.origin!==new URL(base).origin||url.username||url.password||!/^\\/edu\\//.test(url.pathname)||!/nota|avaliac|boletim|detalh|distribu/i.test(url.pathname))continue;\n          if(/exclu|delet|remov|edit|alter|adicion|salvar|cancel|lancar|logout/i.test(url.pathname))continue;\n          const ctx=rowSubject(row,cols);\n          if(!ctx.name&&!ctx.code)continue;\n          url.hash='';\n          jobs.set(url.href,{...ctx,stage:period(label),detail:true,url:url.href});\n        }\n      }\n    }\n    return [...jobs.values()].slice(0,100);\n  }\n  return {read,links,period};\n})();\n(()=>{\n  if(location.origin!=='https://suap.ifmg.edu.br')return;\n  const old=document.querySelector('[data-radar-panel=\"v1\"]');\n  if(old){old.scrollIntoView({block:'nearest'});return}\n  const parser=mobileParser;\n  const host=document.createElement('div');\n  host.setAttribute('data-radar-panel','v1');\n  host.style.cssText='position:fixed;right:14px;bottom:14px;z-index:2147483647;width:min(360px,94vw)';\n  const shadow=host.attachShadow({mode:'closed'});\n  shadow.innerHTML='<style>section{font:14px/1.5 system-ui;background:#101922;color:#fff;border:1px solid #476376;border-radius:14px;padding:16px;box-shadow:0 8px 24px #0004}p{margin:8px 0;color:#deebf4}button{font:600 13px system-ui;border:0;border-radius:8px;padding:10px;cursor:pointer;background:#62e5cc;color:#092820;margin:4px 4px 0 0}#close{background:transparent;color:white;float:right;margin:0;padding:0 4px}button:disabled{opacity:.6}</style><section><button id=\"close\" aria-label=\"Fechar\">✕</button><strong>Radar • Avaliações</strong><p role=\"status\"></p><button id=\"send\" hidden>Abrir prévia no Radar</button><button id=\"copy\" hidden>Copiar avaliações</button><button id=\"file\" hidden>Baixar arquivo</button></section>';\n  document.body.append(host);\n  const status=shadow.querySelector('p'),send=shadow.querySelector('#send'),file=shadow.querySelector('#file'),copy=shadow.querySelector('#copy');\n  const controller=new AbortController();\n  shadow.querySelector('#close').onclick=()=>{controller.abort();host.remove()};\n  const batch=crypto.randomUUID();\n  const destination=new URL(radarUrl);\n  destination.searchParams.set('tab','suap');\n  destination.hash='radar-mobile='+batch;\n  let radarWindow = null;\n  let acknowledged=false;\n  window.addEventListener('message',event=>{\n    if(event.source===radarWindow&&event.origin===destination.origin&&event.data?.type==='radar.mobile.received'&&event.data.batch===batch)acknowledged=true;\n  },{signal:controller.signal});\n  let groups=[],misses=0;\n  const exportData = () => ({version:1,batch,groups});\n  function collectionSummary(){\n    const total=groups.reduce((sum,group)=>sum+group.items.length,0);\n    return total+' avaliações encontradas em '+groups.length+' grupo(s).'+(misses?' '+misses+' detalhe(s) sem leitura.':'');\n  }\n  async function transfer(){\n    send.disabled=true;\n    const summary=collectionSummary();\n    try{\n      // A aba é aberta no clique, depois da leitura das notas.\n      radarWindow=window.open(destination.href,'_blank');\n      if(!radarWindow){status.textContent=summary+' O navegador bloqueou a aba. Use Copiar avaliações.';return;}\n      acknowledged=false;\n      status.textContent=summary+' Enviando para a aba do Radar…';\n      for(let i=0;i<30&&!acknowledged&&!radarWindow.closed&&!controller.signal.aborted;i++){\n        radarWindow.postMessage({type:'radar.mobile.preview',payload:exportData()},destination.origin);\n        await new Promise(done=>setTimeout(done,700));\n      }\n      status.textContent=summary+(acknowledged?' Prévia aberta no Radar. Confira os lançamentos.':' O Radar não confirmou o envio. Use Copiar avaliações.');\n    }catch{status.textContent=summary+' Use Copiar avaliações ou Baixar arquivo.'}\n    finally{send.disabled=false}\n  }\n  send.onclick=transfer;\n  copy.onclick=async()=>{\n    try{\n      await navigator.clipboard.writeText('RADAR-AVALIACOES-V1\\n'+JSON.stringify(exportData()));\n      status.textContent='Avaliações copiadas. Volte ao Radar e use Colar avaliações copiadas.';\n    }catch{status.textContent='O navegador não liberou a cópia. Use Baixar arquivo.'}\n  };\n  file.onclick=()=>{\n    const link=document.createElement('a');\n    link.href=URL.createObjectURL(new Blob([JSON.stringify(exportData())],{type:'application/json'}));\n    link.download='avaliacoes.radar.json';link.click();\n    setTimeout(()=>URL.revokeObjectURL(link.href),3000);\n  };\n  async function collect(){\n    const jobs=parser.links(document,location.href);\n    const modal=Array.from(document.querySelectorAll('dialog[open],[role=dialog],.modal,.popup')).find(el=>el.getClientRects().length&&el.querySelector('table'));\n    groups=parser.read(modal||document,{detail:Boolean(modal)||/nota|avaliac|detalh/i.test(location.pathname)});\n    // Alguns detalhamentos são exibidos dentro de um quadro do próprio SUAP.\n    for(const frame of (modal||document).querySelectorAll('iframe')){\n      try{\n        const page=frame.contentDocument;\n        if(!frame.getClientRects().length||!page||page.location.origin!==location.origin)continue;\n        if(!modal&&!/nota|avaliac|boletim|detalh/i.test(page.location.pathname))continue;\n        groups.push(...parser.read(page,{detail:true}));\n      }catch{}\n    }\n    if(!modal){\n      for(const [i,job] of jobs.entries()){\n        if(controller.signal.aborted)return;\n        status.textContent='Lendo detalhes '+(i+1)+' de '+jobs.length+'…';\n        try{\n          const request=new AbortController();\n          const stop=()=>request.abort();\n          controller.signal.addEventListener('abort',stop,{once:true});\n          const timer=setTimeout(stop,15000);\n          let r;\n          try{r=await fetch(job.url,{credentials:'same-origin',redirect:'error',signal:request.signal,cache:'no-store'})}\n          finally{clearTimeout(timer);controller.signal.removeEventListener('abort',stop)}\n          if(r.status===429||r.status===403||r.status===401){misses+=jobs.length-i;break}\n          if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error();\n          const tpl=document.createElement('template');\n          tpl.innerHTML=await r.text();\n          const found=parser.read(tpl.content,job);\n          if(found.length)groups.push(...found);else misses++;\n        }catch{misses++}\n        if(i+1<jobs.length)await new Promise(done=>setTimeout(done,400));\n      }\n    }\n    if(controller.signal.aborted)return;\n    groups=Array.from(new Map(groups.map(g=>[JSON.stringify(g),g])).values());\n    if(!groups.length){\n      status.textContent='Nenhuma tabela de avaliações reconhecida. Abra o detalhamento de uma matéria no SUAP e execute novamente o favorito Radar SUAP.';\n      return;\n    }\n    file.hidden=send.hidden=copy.hidden=false;\n    status.textContent=collectionSummary()+' Toque em Abrir prévia no Radar.';\n  }\n  collect().catch(()=>{status.textContent='Não foi possível ler esta página. Abra a tabela de avaliações no SUAP e tente novamente.'});\n})();";
  const root=document.getElementById('rg-mobile');
  const field=document.getElementById('rg-mobile-code');
  const msg=document.getElementById('rg-mobile-status');
  if(location.protocol==='https:'){
    const page=new URL(location.pathname,location.origin);
    field.value='javascript:'+encodeURIComponent('void(function(){var radarUrl='+JSON.stringify(page.href)+';\n'+mobileSource+'\n}())');
    document.getElementById('rg-mobile-copy').onclick=async()=>{
      try{await navigator.clipboard.writeText(field.value);msg.textContent='Código copiado.'}
      catch{field.closest('details').open=true;field.focus();field.select();msg.textContent='Selecione e copie o código do campo.'}
    };
  }else{
    root.querySelector('fieldset').hidden=true;
    msg.textContent='O atalho precisa da versão do Radar hospedada em HTTPS.';
  }
  const batch=new URLSearchParams(location.hash.slice(1)).get('radar-mobile');
  if(!window.opener||!/^[0-9a-f-]{36}$/i.test(batch||''))return;
  const source=window.opener;
  const origin='https://suap.ifmg.edu.br';
  const receive=event=>{
    if(event.origin!==origin||event.source!==source||event.data?.type!=='radar.mobile.preview'||event.data.payload?.batch!==batch)return;
    window.dispatchEvent(new CustomEvent('radar-grades-preview',{detail:JSON.stringify(event.data.payload)}));
    if(document.getElementById('radar-grades-inbox').dataset.received!==batch)return;
    source.postMessage({type:'radar.mobile.received',batch},origin);
    window.removeEventListener('message',receive);
    history.replaceState(history.state,'',location.pathname+location.search);
  };
  const listen=()=>window.addEventListener('message',receive);
  if(document.readyState==='complete') listen();
  else document.addEventListener('DOMContentLoaded',listen,{once:true});
})();
