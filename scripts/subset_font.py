# 重新產生 public/song.woff：從 Noto Serif CJK TC Bold 取出遊戲介面用到的所有字。
# 介面文字有改動（新畫面、改名）就跑一次：python3 scripts/subset_font.py <NotoSerifCJK-Bold.ttc>
# 玩家自己輸入的名字不靠這份字型（見 ink.css .identity），所以不必收錄所有常用字。
import re, sys, pathlib
from fontTools.ttLib import TTCollection
from fontTools import subset
root = pathlib.Path(__file__).resolve().parent.parent
src = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
text = ''.join(p.read_text('utf8') for d in ['public', 'app'] for p in (root / d).rglob('*') if p.suffix in {'.js', '.tsx', '.ts', '.css'})
import json
for b in (root / 'bank').glob('*.json'):
    text += ''.join(q.get('src', '') for q in json.loads(b.read_text('utf8')))
text += '神峰問道錄0123456789·／（）「」、，。：；！？…—'
chars = sorted({c for c in text if re.match(r'[\u3000-\u303f\u3400-\u9fff\uff00-\uffef·—…]', c)} | set('0123456789'))
col = TTCollection(src)
font = next(f for f in col.fonts if 'TC' in f['name'].getDebugName(1))
opt = subset.Options(); opt.flavor = 'woff'; opt.notdef_outline = True
sub = subset.Subsetter(opt); sub.populate(text=''.join(chars)); sub.subset(font)
out = root / 'public' / 'song.woff'
font.flavor = 'woff'; font.save(out)
print(len(chars), 'glyphs', out.stat().st_size // 1024, 'KB')
