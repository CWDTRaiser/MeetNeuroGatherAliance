# 指定主題標註：依題幹、選項與詳解標題（lb）的關鍵字，替題目加上 tp（主題代碼陣列）。
# 只看題幹 q 與詳解標題 lb（選項常列鑑別診斷，容易誤標；詳解內文也不看）。重跑會覆蓋 tp。
import json, re, sys
TOPICS = {
  # 疾病
  'mg':   r'myasthen|(?-i:\bMG\b)|(?-i:AChR)|MuSK|LRP4|重症肌無力',   # MG 區分大小寫，避免劑量 mg
  'gbs':  r'Guillain|(?-i:\bGBS\b)|\bAIDP\b|\bAMAN\b|\bAMSAN\b|Miller[- ]Fisher|\bCIDP\b|chronic inflammatory demyelinating',
  'lgs':  r'Lennox|(?-i:\bLGS\b)',
  # 主題
  'channel': r'channelopath|periodic paralysis|myotonia congenita|paramyotonia|episodic ataxia|\bCACNA1|\bSCN[0-9]+A\b|\bKCN[A-Z0-9]+|\bCLCN1\b|Andersen[- ]Tawil|hyperekplexia|Dravet',
  'metamyo': r'McArdle|glycogen storage|glycogenos|Pompe|acid maltase|\bCPT ?(II|2)\b|carnitine|metabolic myopath|mitochondrial myopath|\bMELAS\b|\bMERRF\b|lipid storage myopath|myoadenylate|phosphofructokinase',
  'ataxia':  r'ataxi',
  # 題目形式
  'eeg':  r'\bEEG\b|腦波|electroencephalog|spike[- ]and[- ]wave|\bLPDs?\b|\bGPDs?\b|\bPLEDs?\b|burst[- ]suppression|hypsarrhythm|triphasic',
  'img':  r'\bMRI\b|(?-i:\bCT\b)|\bMRA\b|(?-i:\bCTA\b)|\bDWI\b|FLAIR|T1[- ]?W|T2[- ]?W|angiogra|PET|SPECT|neuroimag|影像|image',
}
# 後天性運動失調：排除遺傳性
HERED = r'repeat expansion|repeat disorder|\bSCA\s?\d|spinocerebellar|Friedreich|telangiectasia|episodic ataxia|hereditary|autosomal|\bAOA\d?\b|fragile X|FXTAS|genetic|CAG repeat|mitochondrial'
def tags(q):
    t = ' '.join([q.get('q', ''), q.get('lb', '')])
    full = t + ' ' + ' '.join(q.get('o', []))
    out = [k for k, p in TOPICS.items() if k not in ('ataxia', 'img') and re.search(p, t, re.I)]
    if re.search(TOPICS['ataxia'], t, re.I) and not re.search(HERED, full, re.I): out.append('ataxia')
    # 影像題：有附圖、題幹提到影像，且不是腦波、肌電圖或神經傳導的附圖
    if q.get('f') and re.search(TOPICS['img'], t, re.I) and not re.search(r'electromyograph|\bEMG\b|nerve conduction|\bNCS\b|\bEEG\b|腦波|肌電', t, re.I): out.append('img')
    if q.get('f') and 'eeg' not in out and re.search(r'\bEEG\b|腦波', t, re.I): out.append('eeg')
    return out
if __name__ == '__main__':
    total = {}
    for path in sys.argv[1:]:
        raw = open(path).read(); bank = json.loads(raw)
        for q in bank:
            tp = tags(q)
            if tp: q['tp'] = tp
            else: q.pop('tp', None)
            for k in tp: total[k] = total.get(k, 0) + 1
        # 保持原本的排版（board 是壓縮成一行，y115 是每欄一行）
        text = json.dumps(bank, ensure_ascii=False, indent=0) if raw.startswith('[\n') else json.dumps(bank, ensure_ascii=False, separators=(',', ':'))
        open(path, 'w').write(text + ('\n' if raw.endswith('\n') else ''))
    print(total)
