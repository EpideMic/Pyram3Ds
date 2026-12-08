"""Reference implementation and fixtures for document 03. Python 3, no third party dependencies.

Usage: python generate_reference.py          writes all fixtures
       python generate_reference.py --check  verifies committed fixtures, writes nothing, exit 1 on mismatch

Outputs (next to this script):
  reference_colours.csv   33 core apex cases, fixture parameters
  reference_extended.csv  edge hues, near ties and parameter variants
  reference_sampling.csv  exact area-sampling cases (GE-04, GE-11)
  golden/*.stl            reference meshes (GE-15 to GE-18) and golden/index.csv

Expected values marked "hand" below are derived by hand from document 03, not from this code.
This is a reference for fixtures; it is not the application and not a substitute for its tests."""
import colorsys, csv, hashlib, io, struct, sys
from pathlib import Path

HERE = Path(__file__).parent
STL_HEADER = 'Pyram3D 0.0.0-reference PYRAMID_MAPPING_V1 mm'

# ---------- colour (GE-04, GE-05) ----------
def decode(c):
    return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4

def encode(u):
    u=min(1.0,max(0.0,u))
    return 12.92*u if u<=0.0031308 else 1.055*u**(1/2.4)-0.055

LUT8=[decode(i/255) for i in range(256)]  # decode table, GE-04

def hsl(r,g,b):
    M,m=max(r,g,b),min(r,g,b); d=M-m; L=(M+m)/2
    if d==0: return 0.0,0.0,L
    S=min(1.0,d/(1-abs(2*L-1)))
    if M==r: H=60*(((g-b)/d)%6)
    elif M==g: H=60*((b-r)/d+2)
    else: H=60*((r-g)/d+4)
    return H%360,S,L

# ---------- apex (GE-06 to GE-09) ----------
def base(preset, part, pitch):
    if preset=='QUAD_RYCB_V1':
        return [(0,pitch),(pitch,pitch),(pitch,0),(0,0)],[0,60,180,240,360]
    return ([(0,0),(pitch,0),(0,pitch)] if part=='A' else
            [(pitch,pitch),(0,pitch),(pitch,0)]),[0,120,240,360]

def apex_hsl(hue,s,l,preset,part='A',pitch=3,alpha=.95,low=1,high=5,invert=True):
    vertices,knots=base(preset,part,pitch)
    G=tuple(sum(v[k] for v in vertices)/len(vertices) for k in (0,1))
    for j in range(len(knots)-1):
        if knots[j]<=hue<knots[j+1]:
            t=(hue-knots[j])/(knots[j+1]-knots[j])
            v,w=vertices[j],vertices[(j+1)%len(vertices)]
            Q=tuple((1-t)*v[k]+t*w[k] for k in (0,1))
            xy=tuple(G[k]+alpha*s*(Q[k]-G[k]) for k in (0,1))
            return (*xy, low+((1-l) if invert else l)*(high-low))
    raise AssertionError('hue outside range')

def apex(rgb,preset,part='A',**kw):
    hue,s,l=hsl(*(v/255 for v in rgb))
    return (hue,s,l,*apex_hsl(hue,s,l,preset,part,**kw))

colours={'black':(0,0,0),'white':(255,255,255),'grey128':(128,128,128),
         'red':(255,0,0),'yellow':(255,255,0),'green':(0,255,0),
         'cyan':(0,255,255),'blue':(0,0,255),'magenta':(255,0,255),
         'orange':(255,128,0),'paleRed':(224,160,160)}
extra={'nearRed359':(255,0,1),'justAboveYellow':(254,255,0),'justBelowYellow':(255,254,0),
       'nearGreyRed':(129,128,128),'darkBlue':(0,0,64),'lightCyan':(200,255,255)}
variants=[dict(pitch=3,alpha=.95,low=1,high=5,invert=True),     # fixture parameters
          dict(pitch=3,alpha=.95,low=.8,high=4,invert=True),    # product defaults (TA-12)
          dict(pitch=3,alpha=.95,low=.8,high=4,invert=False),
          dict(pitch=1.5,alpha=0,low=.2,high=.2,invert=True),
          dict(pitch=20,alpha=.98,low=.2,high=30,invert=False)]
presets=['TRI_RGB_V1','QUAD_RYCB_V1']
parts=lambda preset:['A','B'] if preset.startswith('TRI') else ['square']

# hand: (preset, part, colour) -> (x, y, h) with pitch 3, alpha 0.95, heights 1-5, inversion on
HAND_APEX={('TRI_RGB_V1','A','red'):(.05,.05,3),('TRI_RGB_V1','A','green'):(2.9,.05,3),
    ('TRI_RGB_V1','A','blue'):(.05,2.9,3),('TRI_RGB_V1','A','yellow'):(1.475,.05,3),
    ('TRI_RGB_V1','A','cyan'):(1.475,1.475,3),('TRI_RGB_V1','A','magenta'):(.05,1.475,3),
    ('TRI_RGB_V1','B','red'):(2.95,2.95,3),('TRI_RGB_V1','B','green'):(.1,2.95,3),
    ('TRI_RGB_V1','B','blue'):(2.95,.1,3),('QUAD_RYCB_V1','square','red'):(.075,2.925,3),
    ('QUAD_RYCB_V1','square','yellow'):(2.925,2.925,3),('QUAD_RYCB_V1','square','green'):(2.925,1.5,3),
    ('QUAD_RYCB_V1','square','cyan'):(2.925,.075,3),('QUAD_RYCB_V1','square','blue'):(.075,.075,3),
    ('QUAD_RYCB_V1','square','magenta'):(.075,1.5,3),('TRI_RGB_V1','A','grey128'):(1,1,1+508/255),
    ('TRI_RGB_V1','A','white'):(1,1,1),('TRI_RGB_V1','A','black'):(1,1,5)}

# ---------- footprints and sampling (GE-02, GE-04, GE-11 to GE-13) ----------
def footprints(shape,cols,rows,p):
    """Yield (row, col, part, polygon in model mm) in GE-17 order."""
    for r in range(rows):
        for c in range(cols):
            x,y=c*p,r*p
            if shape=='square':
                yield r,c,'square',[(x,y+p),(x+p,y+p),(x+p,y),(x,y)]
            else:
                yield r,c,'A',[(x,y),(x+p,y),(x,y+p)]
                yield r,c,'B',[(x+p,y+p),(x,y+p),(x+p,y)]

def clip(poly,x0,y0,x1,y1):
    def cut(pts,inside,cross):
        out=[]
        for i,q in enumerate(pts):
            prev=pts[i-1]
            if inside(q):
                if not inside(prev): out.append(cross(prev,q))
                out.append(q)
            elif inside(prev): out.append(cross(prev,q))
        return out
    atx=lambda a,b,x:(x,a[1]+(x-a[0])/(b[0]-a[0])*(b[1]-a[1]))
    aty=lambda a,b,y:(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]),y)
    for inside,cross in [(lambda q:q[0]>=x0,lambda a,b:atx(a,b,x0)),(lambda q:q[0]<=x1,lambda a,b:atx(a,b,x1)),
                         (lambda q:q[1]>=y0,lambda a,b:aty(a,b,y0)),(lambda q:q[1]<=y1,lambda a,b:aty(a,b,y1))]:
        poly=cut(poly,inside,cross)
        if not poly: return []
    return poly

def area(poly):
    return abs(sum(poly[i-1][0]*poly[i][1]-poly[i][0]*poly[i-1][1] for i in range(len(poly))))/2

def sample(img,crop,cols,rows,shape,bg=(1,1,1),p=1.0):
    """img: rows top first of (r8,g8,b8,alpha 0-1; use k/255 to match 8-bit images). Returns [(row,col,part,linear rgb)]."""
    cx,cy,cw,ch=crop; su,sv=cw/cols,ch/rows
    bgl=[decode(v) for v in bg]; out=[]
    for r,c,part,poly in footprints(shape,cols,rows,p):
        src=[(cx+X/p*su,cy+ch-Y/p*sv) for X,Y in poly]
        us=[q[0] for q in src]; vs=[q[1] for q in src]
        acc=[0.0,0.0,0.0]
        for j in range(int(min(vs)),min(len(img),int(max(vs))+1)):        # row-major: v, then u
            for i in range(int(min(us)),min(len(img[0]),int(max(us))+1)):
                piece=clip(src,i,j,i+1,j+1)
                w=area(piece) if len(piece)>2 else 0.0
                if w:
                    *rgb,a=img[j][i]
                    for k in range(3): acc[k]+=w*(a*LUT8[rgb[k]]+(1-a)*bgl[k])
        nominal=area(poly)*(su/p)*(sv/p)
        out.append((r,c,part,[v/nominal for v in acc]))
    return out

R,Gr,B,W,K=(255,0,0,1),(0,255,0,1),(0,0,255,1),(255,255,255,1),(0,0,0,1)
ramp=[[(16*(4*j+i),)*3+(1,) for i in range(4)] for j in range(4)]
sampling_cases=[  # name, image, crop, cols, rows, shape, background
    ('fourColour',[[R,Gr],[B,W]],(0,0,2,2),1,1,'triangle',(1,1,1)),
    ('fourColour',[[R,Gr],[B,W]],(0,0,2,2),1,1,'square',(1,1,1)),
    ('blackWhiteHalves',[[K,W],[K,W]],(0,0,2,2),1,1,'square',(1,1,1)),
    ('halfAlphaRed',[[(255,0,0,128/255)]],(0,0,1,1),1,1,'square',(1,1,1)),
    ('nonIntegerCrop',ramp,(.5,.5,2,2),1,1,'square',(1,1,1)),
    ('rampGrid',ramp,(0,0,4,4),2,2,'triangle',(1,1,1))]

# ---------- mesh (GE-15 to GE-18) ----------
LABEL='ABCDP'
def rotate_lowest(face):
    k=min(range(3),key=lambda i:LABEL.index(face[i][0]))
    return face[k:]+face[:k]

def mesh(shape,cols,rows,rgb_of,p=3,alpha=.95,low=.8,high=4,invert=True,plate=1.2):
    preset='QUAD_RYCB_V1' if shape=='square' else 'TRI_RGB_V1'
    faces=[]
    for r,c,part,poly in footprints(shape,cols,rows,p):
        x,y=c*p,r*p
        ax,ay,h=apex(rgb_of(r,c,part),preset,part,pitch=p,alpha=alpha,low=low,high=high,invert=invert)[3:]
        P=('P',(x+ax,y+ay,plate+h))
        V=[(LABEL[i],(q[0],q[1],plate)) for i,q in enumerate(poly)]
        n=len(V)
        for i in range(n):
            a,b=V[i],V[(i+1)%n]
            faces.append(rotate_lowest((b,a,P) if shape=='square' else (a,b,P)))
    W,H=cols*p,rows*p
    ring=([(c*p,0) for c in range(cols)]+[(W,r*p) for r in range(rows)]+
          [(W-c*p,H) for c in range(cols)]+[(0,H-r*p) for r in range(rows)])
    for i,a in enumerate(ring):
        b=ring[(i+1)%len(ring)]
        faces.append((('',(*a,0)),('',(*b,0)),('',(*b,plate))))
        faces.append((('',(*a,0)),('',(*b,plate)),('',(*a,plate))))
    for r in range(rows):
        for c in range(cols):
            x,y=c*p,r*p
            faces.append((('',(x,y,0)),('',(x,y+p,0)),('',(x+p,y,0))))
            faces.append((('',(x+p,y+p,0)),('',(x+p,y,0)),('',(x,y+p,0))))
    return [tuple(v[1] for v in f) for f in faces]

f32=lambda v:struct.unpack('<f',struct.pack('<f',v))[0]

def validate(faces,shape,cols,rows):
    F=[tuple(tuple(f32(x) for x in v) for v in f) for f in faces]
    top=(4 if shape=='square' else 6)*cols*rows
    assert len(F)==top+4*(cols+rows)+2*cols*rows, 'face count (GE-16)'
    edges={}
    for f in F:
        for i in range(3):
            e=(f[i],f[(i+1)%3]); edges[e]=edges.get(e,0)+1
    assert all(n==1 and edges.get((e[1],e[0]))==1 for e,n in edges.items()), 'closed, consistently wound'
    verts={v for f in F for v in f}
    assert len(verts)-len(edges)//2+len(F)==2, 'Euler characteristic'
    vol=sum((a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6 for a,b,c in F)
    assert vol>0, 'positive volume'
    for a,b,c in F:
        u=[b[k]-a[k] for k in range(3)]; w=[c[k]-a[k] for k in range(3)]
        n=(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])
        assert sum(x*x for x in n)>0, 'no degenerate faces'
    return F

def stl_bytes(F):
    head=STL_HEADER.encode('ascii').ljust(80,b' ')
    out=[head,struct.pack('<I',len(F))]
    for a,b,c in F:
        u=[b[k]-a[k] for k in range(3)]; w=[c[k]-a[k] for k in range(3)]
        n=(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])
        L=sum(x*x for x in n)**.5
        out.append(struct.pack('<12fH',*(x/L for x in n),*a,*b,*c,0))
    return b''.join(out)

palette=list(colours.values())
golden_cases=[('G1_square_1x1','square',1,1,lambda r,c,part:colours['red']),
              ('G2_triangle_1x1','triangle',1,1,lambda r,c,part:colours['red'] if part=='A' else colours['cyan']),
              ('G3_square_3x2','square',3,2,lambda r,c,part:palette[(r*3+c)%11]),
              ('G4_triangle_3x2','triangle',3,2,lambda r,c,part:palette[(2*(r*3+c)+(part=='B'))%11])]

# ---------- checks and outputs ----------
def run_checks():
    for rgb in [*colours.values(),*extra.values()]:
        h,l,s=colorsys.rgb_to_hls(*(v/255 for v in rgb)); H,S,L=hsl(*(v/255 for v in rgb))
        assert abs(h*360-H)<1e-9 and abs(s-S)<1e-12 and abs(l-L)<1e-12
    for (preset,part,name),want in HAND_APEX.items():
        got=apex(colours[name],preset,part)[3:]
        assert all(abs(a-b)<1e-10 for a,b in zip(got,want)), (preset,part,name,got)
    assert abs(encode((decode(0)+decode(1))/2)-0.735357)<1e-6
    assert all(abs(encode(LUT8[c])-c/255)<1e-12 for c in range(256))
    for preset in presets:
        for part in parts(preset):
            G=apex(colours['grey128'],preset,part,pitch=1.5)[3:5]
            for rgb in colours.values():
                assert apex(rgb,preset,part,pitch=1.5,alpha=0)[3:5]==G
            for rgb in [*colours.values(),*extra.values()]:
                for v in variants:
                    a=apex(rgb,preset,part,**{**v,'invert':True}); b=apex(rgb,preset,part,**{**v,'invert':False})
                    assert a[3:5]==b[3:5] and abs(a[-1]+b[-1]-v['low']-v['high'])<1e-10
                    assert v['low']-1e-12<=a[-1]<=v['high']+1e-12
            for anchor in base(preset,part,3)[1][1:]:
                lo=apex_hsl(anchor-1e-9,1,.5,preset,part); hi=apex_hsl(anchor%360,1,.5,preset,part)
                assert all(abs(x-y)<1e-6 for x,y in zip(lo,hi)), ('continuity',preset,part,anchor)
            for near in ('justAboveYellow','justBelowYellow'):
                d=[abs(x-y) for x,y in zip(apex(extra[near],preset,part)[3:5],apex(colours['yellow'],preset,part)[3:5])]
                assert max(d)<0.05, (near,preset,part)
    res={(n,s,r,c,pt):lin for n,img,crop,cols,rows,s,bg in sampling_cases
         for r,c,pt,lin in sample(img,crop,cols,rows,s,bg)}
    hand={('fourColour','triangle',0,0,'A'):(.5,.25,.75),('fourColour','triangle',0,0,'B'):(.5,.75,.25),
          ('fourColour','square',0,0,'square'):(.5,.5,.5),('blackWhiteHalves','square',0,0,'square'):(.5,.5,.5),
          ('halfAlphaRed','square',0,0,'square'):(1,127/255,127/255)}
    weights=[[.25,.5,.25],[.5,1,.5],[.25,.5,.25]]
    hand[('nonIntegerCrop','square',0,0,'square')]=(sum(weights[j][i]*LUT8[16*(4*j+i)] for j in range(3) for i in range(3))/4,)*3
    for k,want in hand.items():
        assert all(abs(a-b)<1e-12 for a,b in zip(res[k],want)), (k,res[k])
    return res

def csv_text(header,rows):
    buf=io.StringIO(); w=csv.writer(buf); w.writerow(header); w.writerows(rows); return buf.getvalue()

def outputs():
    res=run_checks()
    fmt=lambda vals:[f'{v:.12f}' for v in vals]
    header=['preset','part','colour','r8','g8','b8','hueDegrees','saturation','lightness','apexXmm','apexYmm','heightAbovePlateMm']
    files={}
    files['reference_colours.csv']=csv_text(header,[[preset,part,name,*rgb,*fmt(apex(rgb,preset,part))]
        for preset in presets for part in parts(preset) for name,rgb in colours.items()])
    files['reference_extended.csv']=csv_text(['pitchMm','alpha','hMinMm','hMaxMm','invert',*header],
        [[v['pitch'],v['alpha'],v['low'],v['high'],str(v['invert']).lower(),preset,part,name,*rgb,*fmt(apex(rgb,preset,part,**v))]
         for v in variants for preset in presets for part in parts(preset) for name,rgb in {**colours,**extra}.items()])
    files['reference_sampling.csv']=csv_text(['case','shape','row','col','part','linearR','linearG','linearB','srgbR','srgbG','srgbB'],
        [[n,s,r,c,pt,*fmt(lin),*fmt(encode(v) for v in lin)] for (n,s,r,c,pt),lin in res.items()])
    index=[]
    for name,shape,cols,rows,rgb_of in golden_cases:
        F=validate(mesh(shape,cols,rows,rgb_of),shape,cols,rows)
        data=stl_bytes(F); files[f'golden/{name}.stl']=data
        lo=[min(v[k] for f in F for v in f) for k in range(3)]; hi=[max(v[k] for f in F for v in f) for k in range(3)]
        index.append([f'{name}.stl',shape,cols,rows,len(F),hashlib.sha256(data).hexdigest(),*fmt(lo),*fmt(hi)])
    files['golden/index.csv']=csv_text(['file','shape','columns','rows','triangles','sha256',
        'minXmm','minYmm','minZmm','maxXmm','maxYmm','maxZmm'],index)
    return {k:(v.encode() if isinstance(v,str) else v) for k,v in files.items()}

if __name__=='__main__':
    files=outputs()
    if '--check' in sys.argv:
        # CSV line endings depend on the checkout (git core.autocrlf), so they are not compared
        same=lambda k,v:(HERE/k).read_bytes().replace(b'\r\n',b'\n')==v.replace(b'\r\n',b'\n') if k.endswith('.csv') else (HERE/k).read_bytes()==v
        bad=[k for k,v in files.items() if not (HERE/k).exists() or not same(k,v)]
        print('MISMATCH: '+', '.join(bad) if bad else f'all {len(files)} fixture files match')
        sys.exit(1 if bad else 0)
    (HERE/'golden').mkdir(exist_ok=True)
    for k,v in files.items(): (HERE/k).write_bytes(v)
    print(f'{len(files)} fixture files written; mapping, continuity, sampling and mesh checks passed')
