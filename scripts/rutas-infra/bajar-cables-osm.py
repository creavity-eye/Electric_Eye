# Cables submarinos de OpenStreetMap (ODbL) leídos de las teselas vectoriales de Open Infrastructure Map (capa telecoms_communication_line,
# todas las líneas de telecomunicaciones; el filtro «va por el mar» se aplica en preparar-tematicas.mjs). Uso:  pip install mapbox-vector-tile && python3 scripts/rutas-infra/bajar-cables-osm.py 5 data-raw/tematicas/cables-osm.json
# Luego:  node scripts/preparar-tematicas.mjs cables-submarinos.  Zoom 5: el que más cables conserva (a zoom mayor la capa se recorta).
# Datos © colaboradores de OpenStreetMap (ODbL); teselas de openinframap.org.
import sys,json,math,concurrent.futures as cf,urllib.request,collections
import mapbox_vector_tile as m
Z=int(sys.argv[1]); N=2**Z
def ll(z,x,y,px,py,ext):
    n=2**z; fx=(x+px/ext)/n; fy=(y+py/ext)/n
    return [round(fx*360-180,4), round(math.degrees(math.atan(math.sinh(math.pi*(1-2*fy)))),4)]
def get(t):
    z,x,y=t
    for i in range(4):
        try:
            r=urllib.request.urlopen(urllib.request.Request(f'https://openinframap.org/tiles/{z}/{x}/{y}.pbf',headers={'User-Agent':'ElectricEye-datos/1.0 (+https://github.com/TimothyArcher90/Electric_Eye)'}),timeout=30).read(); return t,r
        except Exception as e:
            err=e
    return t,None
tiles=[(Z,x,y) for x in range(N) for y in range(N)]
acc=collections.defaultdict(lambda:{'props':None,'lines':[]}); falla=0
with cf.ThreadPoolExecutor(6) as ex:
    for (z,x,y),b in ex.map(get,tiles):
        if b is None: falla+=1; continue
        if not b: continue
        d=m.decode(b,default_options={'y_coord_down':True}).get('telecoms_communication_line')
        if not d: continue
        ext=d.get('extent',4096)
        for f in d['features']:
            p=f['properties']
            g=f['geometry']; ls=[g['coordinates']] if g['type']=='LineString' else g['coordinates'] if g['type']=='MultiLineString' else []
            a=acc[p['osm_id']]; a['props']=p
            for l in ls: a['lines'].append([ll(z,x,y,c[0],c[1],ext) for c in l])
feats=[{'type':'Feature','properties':a['props'],'geometry':{'type':'MultiLineString','coordinates':a['lines']}} for a in acc.values()]
json.dump({'type':'FeatureCollection','features':feats},open(sys.argv[2],'w'))
print(len(feats),'fallos',falla)
