from pathlib import Path
import json, re, xml.etree.ElementTree as ET

work = Path(__file__).resolve().parent
bundle = work.parent / 'icons'
source = (work / 'upstream-client.js').read_text(encoding='utf-8')
brand_section = source.split('var PROVIDERS = [', 1)[1].split('function detectProvider', 1)[0]
ids = re.findall(r"\bid: '([a-z]+)'", brand_section)
assets = re.findall(r"(?:\bsvg:|\bFALLBACK_SVG =) '(<svg\b[^']+</svg>)'", brand_section)
assert ids == 'openai anthropic google deepseek zhipu xai meta mistral qwen moonshot cohere'.split(), ids
assert len(assets) == len(ids) + 1

def svg_paths(markup):
    root = ET.fromstring(markup)
    assert root.tag.split('}')[-1] == 'svg' and root.get('viewBox') == '0 0 24 24'
    paths = []
    for child in root:
        tag = child.tag.split('}')[-1]
        assert tag in ('title', 'path') and not len(child)
        if tag == 'title':
            continue
        assert set(child.attrib) <= {'d', 'fill', 'fill-rule'}
        d = child.attrib['d']
        assert re.fullmatch(r'[MmLlHhVvCcSsQqTtAaZz0-9eE,.+\-\s]+', d)
        fill = child.get('fill', root.get('fill', 'currentColor'))
        assert fill == 'currentColor' or re.fullmatch(r'#[0-9a-fA-F]{6}', fill)
        rule = child.get('fill-rule', root.get('fill-rule'))
        assert rule in (None, 'evenodd', 'nonzero')
        paths.append([d, fill] + ([rule] if rule else []))
    assert paths
    return paths

icons = dict(zip(ids + ['unknown'], map(svg_paths, assets), strict=True))
icons['minimax'] = svg_paths((work / 'minimax.svg').read_text(encoding='utf-8'))
icon_js = '{\n' + ',\n'.join('      ' + json.dumps(brand) + ': ' + json.dumps(paths, separators=(',', ':')) for brand, paths in icons.items()) + '\n    }'
template = (work / 'client-template.js').read_text(encoding='utf-8')
assert template.count('/* ASSET_MAP */') == 1
(bundle / 'client.js').write_text(template.replace('/* ASSET_MAP */', icon_js), encoding='utf-8')
notice = (work / 'UPSTREAM-LICENSE').read_text(encoding='utf-8').strip()
assert 'Copyright (c) 2026 ZG2017' in notice
lobehub = notice.replace('Copyright (c) 2026 ZG2017', 'Copyright (c) 2023 LobeHub')
(bundle / 'THIRD-PARTY-NOTICES.txt').write_text(
    'ZG2017/dsh-plugin-model-icons - brand path data and fallback icon\n'
    'Source: https://github.com/ZG2017/dsh-plugin-model-icons/tree/edae62af495feb14b7cdd417b39650669fc8beeb\n'
    'Upstream credits Simple Icons (CC0) and LobeHub Icons (MIT) for the brand artwork.\n\n'
    + notice + '\n\nLobeHub Icons - including the MiniMax mark\n'
    'Source: https://unpkg.com/@lobehub/icons-static-svg@1.94.0/icons/minimax.svg\n'
    'License: https://github.com/lobehub/lobe-icons/blob/master/LICENSE\n\n'
    + lobehub + '\n\nTrademarks belong to their respective owners.\n', encoding='utf-8')
print(f'Embedded {len(icons) - 1} brands plus fallback as validated path geometry.')
