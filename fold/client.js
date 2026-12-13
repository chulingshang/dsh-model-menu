// Collapsible provider groups for the DSH composer model menu.
//
// DSH 0.3 renders the menu as <div data-model-menu> containing one
// <section role="group" data-menu-group> per provider, each with a
// <div data-menu-group-heading> label followed by the model buttons.
// Nothing in 0.3 collapses those sections, so this plugin folds them from
// the outside: a CSS rule hides a section's children unless the section
// carries the data-fold-open flag, and a delegated click/keydown handler
// toggles that flag. The flag lives on the <section>, which React never
// rewrites, so re-renders cannot undo a fold.
//
// Groups start folded: the menu opens as a compact provider list, and the
// expanded set (not the collapsed set) is what persists per provider name.
window.__ModuleLoader__.load({
  id: '@local/dsh-model-menu-fold',
  factory() {
    const STORAGE_KEY = 'dsh.model-menu-fold.expanded.v1';
    const MENU = '[data-model-menu]';
    const SECTION = 'section[data-menu-group]';
    const HEADING = '[data-menu-group-heading]';
    const OPEN = 'data-fold-open';
    const STYLE_ID = 'dsh-model-menu-fold-style';

    const CSS = [
      // Folded by default: hide everything but the sticky-start anchor and the heading.
      'section[data-menu-group]:not([' + OPEN + ']) > *:not([data-menu-group-start]):not(' + HEADING + '){display:none!important}',

      // Bigger, easier-to-hit group headings (host ships 11px/500).
      'section[data-menu-group] > ' + HEADING + '{font-size:13px;font-weight:600;line-height:18px;',
      'padding:5px 7px 3px;cursor:pointer;-webkit-user-select:none;user-select:none}',

      // Fold affordance: a small triangle after the label.
      'section[data-menu-group] > ' + HEADING + "::after{content:'';display:inline-block;width:0;height:0;",
      'border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid currentColor;',
      'opacity:.55;margin-left:6px;transform:translateY(-1px);transition:transform .12s ease}',
      'section[data-menu-group]:not([' + OPEN + ']) > ' + HEADING + '::after{transform:rotate(-90deg)}',

      // Bigger model rows (host ships 13px names in 34px rows).
      MENU + ' [role="menuitemradio"]{font-size:14px;min-height:38px}',
      MENU + ' [role="menuitemradio"] span{font-size:inherit!important;line-height:20px!important}',
      MENU + ' input{font-size:13px!important}',
    ].join('');

    function readState() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(list) ? list.filter((value) => typeof value === 'string') : []);
      } catch {
        return new Set();
      }
    }

    function writeState(state) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...state]));
      } catch {
        // Storage unavailable (private mode): folds simply do not persist.
      }
    }

    function headingOf(section) {
      return section.querySelector(':scope > ' + HEADING);
    }

    function nameOf(section) {
      const heading = headingOf(section);
      return heading ? (heading.textContent || '').trim() : '';
    }

    function menuOf(node) {
      return node instanceof Element ? node.closest(MENU) : null;
    }

    // With a search query typed the menu lists filtered hits; folding would hide results.
    function searching(menu) {
      const input = menu ? menu.querySelector('input') : null;
      return input !== null && input.value.trim().length > 0;
    }

    function syncSection(section, state, menu) {
      const heading = headingOf(section);
      const name = nameOf(section);
      if (heading === null || name === '') return;
      const open = searching(menu) || state.has(name);
      if (open) section.setAttribute(OPEN, '');
      else section.removeAttribute(OPEN);
      heading.setAttribute('role', 'button');
      heading.setAttribute('aria-expanded', String(open));
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '0');
    }

    function syncAll(state) {
      for (const menu of document.querySelectorAll(MENU)) {
        for (const section of menu.querySelectorAll(SECTION)) syncSection(section, state, menu);
      }
    }

    function toggle(heading, state) {
      const section = heading.parentElement;
      if (section === null || !section.matches(SECTION)) return;
      const name = nameOf(section);
      if (name === '') return;
      if (state.has(name)) state.delete(name);
      else state.add(name);
      writeState(state);
      syncSection(section, state, menuOf(section));
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const state = readState();

        ctx.effect(() => {
          if (document.getElementById(STYLE_ID) === null) {
            const style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = CSS;
            document.head.append(style);
          }

          let frame = 0;
          const schedule = () => {
            if (frame !== 0) return;
            frame = window.requestAnimationFrame(() => {
              frame = 0;
              syncAll(state);
            });
          };

          const onClick = (event) => {
            const target = event.target instanceof Element ? event.target : null;
            const heading = target === null ? null : target.closest(HEADING);
            if (heading === null) return;
            const section = heading.parentElement;
            if (section === null || !section.matches(SECTION)) return;
            event.preventDefault();
            event.stopPropagation();
            toggle(heading, state);
          };

          const onKeyDown = (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const target = event.target;
            if (!(target instanceof Element) || !target.matches(HEADING)) return;
            event.preventDefault();
            event.stopPropagation();
            toggle(target, state);
          };

          const onInput = (event) => {
            if (event.target instanceof HTMLInputElement) schedule();
          };

          document.addEventListener('click', onClick, true);
          document.addEventListener('keydown', onKeyDown, true);
          document.addEventListener('input', onInput, true);

          const observer = new MutationObserver(schedule);
          observer.observe(document.body, { childList: true, subtree: true });

          schedule();

          return () => {
            observer.disconnect();
            document.removeEventListener('click', onClick, true);
            document.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('input', onInput, true);
            if (frame !== 0) window.cancelAnimationFrame(frame);
            const style = document.getElementById(STYLE_ID);
            if (style !== null) style.remove();
            for (const section of document.querySelectorAll('section[data-menu-group][' + OPEN + ']')) {
              section.removeAttribute(OPEN);
            }
          };
        });
      },
    };
  },
});
