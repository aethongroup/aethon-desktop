# The icon the app carried before the current brown mark: white brick pyramid on the
# blue gradient tile. Geometry measured from the 192 px master (old_launcher_xxx.png).
from PIL import Image, ImageDraw
import io, base64, sys

TOP=(42,133,254); BOT=(12,56,140)
BRICKS=[  # x0,y0,x1,y1, alpha (192 space)
 (80,36,111,54,1.0),
 (63,58,93,77,0.78),(98,58,129,77,1.0),
 (45,81,76,100,1.0),(80,81,111,100,0.78),(115,81,146,100,1.0),
 (27,104,58,123,0.78),(62,104,94,123,1.0),(98,104,129,123,0.78),(133,104,164,123,1.0),
 (38,148,154,155,1.0),
]
RAD=3.4  # corner radius in 192 space

def render(S, ss=4):
    W=S*ss
    k=W/192.0
    img=Image.new('RGBA',(W,W),(0,0,0,0))
    d=ImageDraw.Draw(img)
    for y in range(W):
        t=y/(W-1)
        c=(round(TOP[0]+(BOT[0]-TOP[0])*t),round(TOP[1]+(BOT[1]-TOP[1])*t),round(TOP[2]+(BOT[2]-TOP[2])*t),255)
        d.line([(0,y),(W,y)],fill=c)
    for x0,y0,x1,y1,al in BRICKS:
        box=[round(x0*k),round(y0*k),round(x1*k),round(y1*k)]
        d.rounded_rectangle(box,radius=max(1,round(RAD*k)),fill=(255,255,255,round(255*al)))
    return img.resize((S,S),Image.LANCZOS)

def b64(S):
    b=io.BytesIO(); render(S).save(b,'PNG',optimize=True); return base64.b64encode(b.getvalue()).decode()

if __name__=='__main__':
    for S,name in [(512,'icon-512.png'),(192,'icon-192.png'),(180,'apple-touch-icon.png'),(32,'favicon-32.png'),(16,'favicon-16.png'),(192,'logo-hdr.png')]:
        render(S).save('/downloads/mahdy3/'+name,'PNG',optimize=True); print(name,S)
    imgs=[render(16),render(32),render(48)]
    imgs[2].save('/downloads/mahdy3/favicon.ico',format='ICO',sizes=[(16,16),(32,32),(48,48)])
    print('favicon.ico')
    open('/tmp/splash_b64.txt','w').write(b64(320))
    print('splash b64 chars',len(open('/tmp/splash_b64.txt').read()))
