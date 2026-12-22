# Converts the text-only LanguageTool XML rules to compact JSON, plus an example set.
import sys,re,json,collections,xml.etree.ElementTree as E
try: from re import _parser as sp
except ImportError: import sre_parse as sp
src,out=sys.argv[1],sys.argv[2]
class No(Exception): pass
def yes(x,k): return x.get(k)=='yes'
def expand(rx,limit=300):
    """All strings of a finite regex, or None."""
    try: t=sp.parse(rx)
    except Exception: return None
    def seq(items):
        res=['']
        for op,av in items:
            n=str(op)
            if n=='LITERAL': alts=[chr(av)]
            elif n=='IN':
                alts=[]
                for o,a in av:
                    if str(o)=='LITERAL': alts.append(chr(a))
                    elif str(o)=='RANGE' and a[1]-a[0]<12: alts+= [chr(c) for c in range(a[0],a[1]+1)]
                    else: return None
            elif n=='BRANCH':
                alts=[]
                for b in av[1]:
                    s=seq(b)
                    if s is None: return None
                    alts+=s
            elif n=='SUBPATTERN':
                if av[1] or av[2]: return None
                alts=seq(av[3])
            elif n=='MAX_REPEAT' and av[1]<=2:
                s=seq(av[2])
                if s is None: return None
                alts=[]
                for k in range(av[0],av[1]+1):
                    p=['']
                    for _ in range(k): p=[a+b for a in p for b in s]
                    alts+=p
            else: return None
            if alts is None: return None
            res=[a+b for a in res for b in alts]
            if len(res)>limit: return None
        return res
    return seq(t)
SPECIAL={'SENT_START':1,'SENT_END':2}
def word(x,cs0):
    """matcher [flags, literals|regex]; flags 1 case-sensitive, 2 regex, 4 negate"""
    if any(x.get(k) for k in('inflected','chunk','chunk_re','negate_pos')) and any(yes(x,k) for k in('inflected','negate_pos')) or x.get('chunk') or x.get('chunk_re'): raise No('word class')
    t=(x.text or '').strip()
    pos=x.get('postag')
    if pos:
        if pos in SPECIAL and not yes(x,'postag_regexp') and not t: return {'s':SPECIAL[pos]}
        raise No('word class')
    cs=yes(x,'case_sensitive') if x.get('case_sensitive') else cs0
    if yes(x,'regexp'):
        body=t; m=re.match(r'\(\?i\)(.*)$',body,re.S); 
        if m: body=m.group(1); cs=False
        ex=expand(body)
        r={'l':sorted(set(ex))} if ex and '' not in ex else {'r':body}
    elif t: r={'l':[t]}
    else: r={}
    if 'l' in r and not cs: r['l']=sorted({w.lower() for w in r['l']})
    if cs: r['c']=1
    if yes(x,'negate'): r['n']=1
    return r
def pattern(p,cs):
    toks=[]; marker=[None,None]
    def tok(x):
        if x.find('match') is not None: raise No('back reference')
        r=word(x,cs)
        ex=[]
        for e in x.findall('exception'):
            w=word(e,cs); sc=e.get('scope')
            if e.get('spacebefore') and not w: raise No('exception form')
            if sc: w['o']={'next':1,'previous':2,'current':0}[sc]
            ex.append(w)
        if ex: r['x']=ex
        for a,b in(('min','m'),('max','M'),('skip','k')):
            if x.get(a): r[b]=int(x.get(a))
        sb=x.get('spacebefore')
        if sb: r['b']=1 if sb=='yes' else 0
        toks.append(r)
    def walk(n):
        for c in n:
            if c.tag=='token': tok(c)
            elif c.tag=='marker':
                marker[0]=len(toks); walk(c); marker[1]=len(toks)
            elif c.tag=='or':
                toks.append({'or':[word(z,cs) for z in c]})
                if any(z.find('exception') is not None for z in c): raise No('or with exception')
            elif c.tag=='example': pass
            else: raise No(c.tag)
    walk(p)
    return toks,marker
def parts(s):
    out=[]
    def add(t):
        for i,a in enumerate(re.split(r'\\(\d)',re.sub(r'[ \t\r\n]+',' ',t or ''))):
            if i%2: out.append([int(a)])
            elif a: out.append(a)
    add(s.text)
    for c in s:
        if c.tag=='match':
            if c.get('postag'): raise No('word-form suggestion')
            q=[int(c.get('no'))]
            if c.get('regexp_match') is not None or c.get('case_conversion'): q+=[c.get('regexp_match') or '',c.get('regexp_replace') or '',c.get('case_conversion') or '']
            out.append(q)
        else: out.extend(parts(c))
        add(c.tail)
    return out
def sug(m): return [parts(s) for s in m.iter('suggestion')]
stat=collections.Counter(); rules=[]; exs=[]
root=E.parse(src).getroot()
def one(x,gid,cat,shared,group,off):
    stat['all']+=1
    try:
        for t in x.iter():
            if t.tag in('filter','unify','and','phraseref'): raise No(t.tag)
        if group is not None and (group.get('min_prev_matches') or group.get('distance_tokens')): raise No('document count')
        rid=x.get('id') or gid
        r={'id':rid}
        rx=x.find('regexp')
        msg=x.find('message')
        if rx is not None:
            r['rx']=rx.text.strip(); r['cs']=int(yes(rx,'case_sensitive')); 
            if rx.get('mark'): r['mk']=int(rx.get('mark'))
        else:
            p=x.find('pattern'); r['p'],mk=pattern(p,yes(p,'case_sensitive'))
            if mk[0] is not None: r['mk']=mk
        ap=[]
        for a in shared+x.findall('antipattern'):
            t,mk=pattern(a,yes(a,'case_sensitive')); ap.append(t)
        if ap: r['a']=ap
        r['s']=sug(msg)+[q for s in x.findall('suggestion') for q in sug2(s)]
        r['t']=parts(msg)
        if off(x): r['off']=1
        rules.append(r); stat['usable']+=1; stat['with suggestion']+=bool(r['s']); stat['off']+= 'off' in r
        for e in x.findall('example'):
            exs.append([len(rules)-1,1 if e.get('correction') is not None or e.get('type')=='triggers_error' else 0,''.join(e.itertext()),e.get('correction'),''.join((c.text or '') for c in e.findall('marker'))])
    except No as n: stat['no: '+str(n)]+=1
def sug2(s):
    w=E.Element('m'); w.append(s); return sug(w)
for cat in root.iter('category'):
    for x in cat:
        quiet=lambda n: n.get('default')in('off','temp_off') or n.get('is_goal_specific')=='true' or 'picky' in (n.get('tags') or '').split()
        o=lambda y,g=None: any(quiet(n) for n in (cat,g,y) if n is not None)
        if x.tag=='rule': one(x,None,cat,[],None,o)
        elif x.tag=='rulegroup':
            sh=x.findall('antipattern')
            for y in x.findall('rule'): one(y,x.get('id'),cat,sh,x,lambda z,g=x:o(z,g))
json.dump(rules,open(out+'.rules.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(exs,open(out+'.ex.json','w'),ensure_ascii=False)
print(src.split('/')[-1],dict(stat.most_common()))
