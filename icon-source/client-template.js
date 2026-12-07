// Brand geometry is locally vendored; see THIRD-PARTY-NOTICES.txt.
window.__ModuleLoader__.load({
  id: '@local/dsh-composer-model-icons',
  factory(require) {
    const { createElement: h } = require('react');
    const slot = 'conversation.input.model.label';
    const icons = /* ASSET_MAP */;
    const brands = [
      ['openai', /\b(?:gpt(?=\b|\d)|chatgpt|codex|openai|o[1-4](?=\b|[-_]))/i],
      ['anthropic', /\b(?:claude|anthropic)\b/i],
      ['google', /\b(?:gemini|google|gemma(?=\b|\d)|palm|bard)/i],
      ['deepseek', /\bdeep[- ]?seek\b|深度求索/i],
      ['zhipu', /\bglm(?=\b|\d)|\b(?:zhipu|chatglm|z[-.]ai)\b|智谱|清言/i],
      ['xai', /\b(?:grok|x[- ]?ai)\b/i],
      ['meta', /\b(?:llama(?=\b|\d)|meta\b)/i],
      ['mistral', /\b(?:mistral|mixtral|pixtral|codestral|devstral)\b/i],
      ['qwen', /\b(?:qwen|tongyi\b|alibaba\b)|千问|通义/i],
      ['moonshot', /\b(?:kimi|moonshot)\b|月之暗面/i],
      ['minimax', /\bmini[- ]?max\b|稀宇/i],
      ['cohere', /\b(?:cohere|command[- ]?r)\b/i],
    ];
    const brandIn = (value) => {
      const text = (value ?? '').normalize('NFKC').replaceAll('_', '-');
      return brands.find(([, pattern]) => pattern.test(text))?.[0];
    };
    const layout = {
      display: 'inline-flex', alignItems: 'center', maxWidth: '100%',
      minWidth: 0, gap: 4, verticalAlign: 'baseline', whiteSpace: 'nowrap',
    };
    const truncated = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' };
    const badgeBase = { display: 'inline-flex', alignItems: 'center', flex: 'none',
      borderRadius: 999, padding: '1px 8px', fontSize: 11, lineHeight: '17px',
      fontWeight: 500, whiteSpace: 'nowrap' };
    const neutral = { background: 'var(--dsw-alias-bg-module-platform)', color: 'var(--dsw-alias-label-secondary)' };
    const badgeTones = { neutral };
    for (const [tone, token, tint] of [['info', 'business', 10], ['success', 'success', 10], ['warning', 'warn', 12]]) {
      const color = `var(--dsw-alias-state-${token}-primary)`;
      badgeTones[tone] = { color: 'var(--dsw-alias-label-primary)', background: `color-mix(in srgb, ${color} ${tint}%, transparent)` };
    }
    function iconFor(brand) {
      return h('svg', {
        'aria-hidden': true, focusable: 'false', 'data-composer-model-brand': brand,
        viewBox: '0 0 24 24', fill: 'none', width: 14, height: 14,
        style: { display: 'block', flex: 'none', pointerEvents: 'none' },
      }, icons[brand].map(([d, fill, fillRule], key) => h('path', { key, d, fill, fillRule })));
    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const ModelIconLabel = ({ model, provider, placement }) => {
          if (placement !== 'trigger' && placement !== 'menu' && placement !== 'option') return model.name;
          const modelLeaf = model.id.split(/[/:]/).at(-1);
          const brand = brandIn(modelLeaf) ?? brandIn(model.name) ?? brandIn(provider?.id) ?? 'unknown';
          const sourceBadge = model.badge;
          const badge = sourceBadge ? h('span', {
            style: { ...badgeBase, ...(badgeTones[sourceBadge.tone] ?? neutral) },
          }, ctx.locale.resolveText(sourceBadge.text)) : null;
          return h('span', { style: layout }, iconFor(brand),
            placement === 'trigger' ? badge : null,
            placement === 'trigger' && badge ? ' ' : null,
            h('span', { style: truncated }, model.name),
            placement !== 'trigger' && badge ? ' ' : null,
            placement === 'trigger' ? null : badge);
        };
        ctx.slots.inject(slot, () => ctx.slots.register({ name: slot }, ModelIconLabel));
      },
    };
  },
});
