// Collapsible provider groups for the DSH composer model menu.
//
// DSH 0.3 renders the menu as <div data-model-menu> containing one
// <section role="group" data-menu-group> per provider, each with a
// <div data-menu-group-heading> label followed by the model buttons. The
// button of the model in use carries aria-checked="true".
// Nothing in 0.3 collapses those sections, so this plugin folds them from the
// outside: a CSS rule hides a section's children unless the section carries the
// data-fold-open flag, and a delegated click/keydown handler toggles that flag.
// The flag lives on the <section>, which React never rewrites, so re-renders
// cannot undo a fold.
//
// Every time the menu opens it starts from the model in use: that model's
// provider group is moved to the top and opened, and every other group is
// folded, whatever was open the last time. Opening another group during the
// same visit is allowed; the next open resets to the current model again.
window.__ModuleLoader__.load({
  id: '@local/dsh-model-menu-fold',
  factory() {
    const MENU = '[data-model-menu]';
    const SECTION = 'section[data-menu-group]';
    const HEADING = '[data-menu-group-heading]';
    const CHECKED = 'button[role="menuitemradio"][aria-checked="true"]';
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
      'opacity:.55;transform:translateY(-1px);transition:transform .12s ease}',
      'section[data-menu-group]:not([' + OPEN + ']) > ' + HEADING + '::after{transform:rotate(-90deg)}',

      // The provider of the model in use reads as the anchor of the menu.
      'section[data-menu-group][data-fold-current] > ' + HEADING + '{color:inherit;opacity:1}',
      'section[data-menu-group]:not([data-fold-current]) > ' + HEADING + '{opacity:.72}',

      // Bigger model rows (host ships 13px names in 34px rows).
      MENU + ' [role="menuitemradio"]{font-size:14px;min-height:38px}',
      MENU + ' [role="menuitemradio"] span{font-size:inherit!important;line-height:20px!important}',
      MENU + ' input{font-size:13px!important}',
    ].join('');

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

    // The section holding the model in use, or null (e.g. the provider list pane).
    function currentSection(menu) {
      const checked = menu.querySelector(CHECKED);
      const section = checked === null ? null : checked.closest(SECTION);
      return section !== null && menu.contains(section) ? section : null;
    }

    // Move a section above its siblings. Moving a focused subtree can drop focus
    // in Chromium, so put it back when the moved section held the focused row.
    function promote(section) {
      const parent = section.parentElement;
      if (parent === null) return;
      let first = null;
      for (const child of parent.children) {
        if (child.matches(SECTION)) {
          first = child;
          break;
        }
      }
      if (first === null || first === section) return;
      const active = document.activeElement;
      const restore = active instanceof HTMLElement && section.contains(active) ? active : null;
      try {
        parent.insertBefore(section, first);
      } catch {
        return;
      }
      if (restore !== null && document.activeElement !== restore) {
        try {
          restore.focus({ preventScroll: true });
        } catch {
          // Focus moved on purpose; nothing to repair.
        }
      }
    }

    // One record per open menu: which groups the visitor opened, and whether the
    // model in use has been located yet (it can render a frame later than the
    // first group, since the list is built incrementally).
    const sessions = new WeakMap();

    function syncMenu(menu) {
      const sections = Array.from(menu.querySelectorAll(SECTION));
      const isSearching = searching(menu);
      const current = isSearching ? null : currentSection(menu);
      // The section list is built incrementally and swapped between panes, so its
      // shape doubles as the "this is a fresh render" signal. Sorted, so promoting a
      // section does not read as a new render.
      const key = sections.map((section) => nameOf(section)).sort().join('\u0000');
      let session = sessions.get(menu);

      if (session === undefined || session.key !== key) {
        session = { open: new Set(), resolved: false, key };
        sessions.set(menu, session);
      }
      if (current !== null) {
        // Only the first sync of this render sets the open set; later syncs must not
        // undo a group the visitor folded by hand.
        if (!session.resolved) {
          const name = nameOf(current);
          session.open.clear();
          if (name !== '') session.open.add(name);
          session.resolved = true;
        }
        promote(current);
      }

      for (const section of sections) {
        const heading = headingOf(section);
        const name = nameOf(section);
        if (heading === null || name === '') continue;
        const open = isSearching || session.open.has(name);
        if (open) section.setAttribute(OPEN, '');
        else section.removeAttribute(OPEN);
        if (current === section) section.setAttribute('data-fold-current', '');
        else section.removeAttribute('data-fold-current');
        heading.setAttribute('role', 'button');
        heading.setAttribute('aria-expanded', String(open));
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '0');
      }
    }

    function syncAll() {
      for (const menu of document.querySelectorAll(MENU)) syncMenu(menu);
    }

    function toggle(heading) {
      const section = heading.parentElement;
      if (section === null || !section.matches(SECTION)) return;
      const name = nameOf(section);
      if (name === '') return;
      const menu = menuOf(section);
      if (menu === null) return;
      const session = sessions.get(menu);
      if (session === undefined) return;
      if (session.open.has(name)) session.open.delete(name);
      else session.open.add(name);
      syncMenu(menu);
    }

    return {
      inject: ['slots'],
      apply(ctx) {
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
              syncAll();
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
            toggle(heading);
          };

          const onKeyDown = (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const target = event.target;
            if (!(target instanceof Element) || !target.matches(HEADING)) return;
            event.preventDefault();
            event.stopPropagation();
            toggle(target);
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
            for (const section of document.querySelectorAll('section[data-menu-group][data-fold-current]')) {
              section.removeAttribute('data-fold-current');
            }
          };
        });
      },
    };
  },
});
