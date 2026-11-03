# Camino más corto por vías OSM bajadas con descargar_pasillo.py (FUENTES §11 quater). RAIZ_DATOS = carpeta con op/.
# Camino más corto por las vías OSM (op/<clave>.json) entre puntos sucesivos. Devuelve lista de [lon,lat] y km, o None.
import json,heapq,math
def km(a,b):
    x=math.radians(b[0]-a[0])*math.cos(math.radians((a[1]+b[1])/2)); y=math.radians(b[1]-a[1]); return 6371*math.hypot(x,y)
def grafo(clave):
    el=json.load(open(__import__('os').path.join(RAIZ_DATOS,'op',f'{clave}.json')))['elements']; G={}
    for w in el:
        g=w.get('geometry') or []
        c=[(round(p['lon'],6),round(p['lat'],6)) for p in g if p]
        for a,b in zip(c,c[1:]):
            d=km(a,b); G.setdefault(a,[]).append((b,d)); G.setdefault(b,[]).append((a,d))
    # Huecos de digitalización: une cada extremo suelto con el nodo más cercano a < SALTO km (en recta).
    if SALTO:
        grado={n:len(v) for n,v in G.items()}; celda={}
        for n in G: celda.setdefault((int(n[0]*50),int(n[1]*50)),[]).append(n)
        for n,g in grado.items():
            if g!=1: continue
            cx,cy=int(n[0]*50),int(n[1]*50); best=None
            for dx in (-1,0,1):
                for dy in (-1,0,1):
                    for m in celda.get((cx+dx,cy+dy),[]):
                        if m!=n and all(m!=v for v,_ in G[n]):
                            d=km(n,m)
                            if d<SALTO and (best is None or d<best[1]): best=(m,d)
            if best: G[n].append(best); G[best[0]].append((n,best[1]))
    return G
SALTO=0.5
RAIZ_DATOS='.'
def cercano(G,p):
    best=min(G,key=lambda n:km(n,p)); return best,km(best,p)
def camino(G,a,b):
    dist={a:0};prev={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b: break
        if d>dist[u]: continue
        for v,w in G[u]:
            nd=d+w
            if nd<dist.get(v,1e18): dist[v]=nd;prev[v]=u;heapq.heappush(h,(nd,v))
    if b not in dist: return None,None
    p=[b]
    while p[-1]!=a: p.append(prev[p[-1]])
    return p[::-1],dist[b]
def trazar(clave,pts,maxsnap=3.0,rodeo=1.6):
    G=grafo(clave)
    if not G: return None,'sin vías'
    nodos=[]
    for p in pts:
        n,d=cercano(G,p)
        if d>maxsnap: return None,f'estación a {d:.1f} km de la vía'
        nodos.append(n)
    co=[];tot=0;recta=0
    for a,b in zip(nodos,nodos[1:]):
        c,d=camino(G,a,b)
        if c is None: return None,'vías sin conexión'
        co+=c if not co else c[1:]; tot+=d; recta+=km(a,b)
    if recta and tot>rodeo*recta: return None,f'rodeo {tot/recta:.2f}× la recta'
    return co,round(tot)
