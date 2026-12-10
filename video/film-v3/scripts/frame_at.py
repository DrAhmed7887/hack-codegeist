import json,sys
d=json.load(open('src/timeline.json'));S={s['id']:s for s in d['scenes']}
def W(i,w,n=0):
    xs=[x['start'] for x in S[i]['rawWords'] if x['w'].lower().strip(',.:?!')==w.lower()]
    return xs[n]
out=[]
for a in sys.argv[1:]:
    i,w,off=a.split(':'); out.append(str(S[i]['from']+int((W(i,w)+float(off))*30)))
print(' '.join(out))
