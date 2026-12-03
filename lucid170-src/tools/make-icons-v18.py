import os,struct,io
from PIL import Image, ImageDraw, ImageFilter, ImageChops
SRC=Image.open('/downloads/lucid/icon-1024.png').convert('RGBA')
BG=(6,6,13,255)
def orb(s): return SRC.resize((s,s),Image.LANCZOS)
def aa(draw_fn,size,ss=4):
    big=draw_fn(size*ss); return big.resize((size,size),Image.LANCZOS)
def tile(size,ratio,shape):
    def f(S):
        m=Image.new('L',(S,S),0);d=ImageDraw.Draw(m)
        if shape=='round': d.ellipse((0,0,S-1,S-1),fill=255)
        elif shape=='sq': d.rectangle((0,0,S,S),fill=255)
        else: d.rounded_rectangle((0,0,S-1,S-1),radius=int(S*.22),fill=255)
        im=Image.new('RGBA',(S,S),(0,0,0,0));im.paste(Image.new('RGBA',(S,S),BG),(0,0),m)
        o=int(S*ratio);im.alpha_composite(orb(o),((S-o)//2,(S-o)//2));out=Image.new('RGBA',(S,S),(0,0,0,0));out.paste(im,(0,0),m);return out
    return aa(f,size)
def pad(size,ratio):
    im=Image.new('RGBA',(size,size),(0,0,0,0));o=int(size*ratio);im.alpha_composite(orb(o),((size-o)//2,(size-o)//2));return im
def mono(size,ratio=.60):
    o=int(size*ratio);s=orb(o);a=s.split()[3]
    lum=s.convert('L').point(lambda v:int(110+v*0.57))
    al=ImageChops.multiply(a,lum)
    im=Image.new('RGBA',(size,size),(0,0,0,0));w=Image.new('RGBA',(o,o),(255,255,255,255));w.putalpha(al)
    im.alpha_composite(w,((size-o)//2,(size-o)//2));return im
W='/downloads/lucid/'
# web
for n,s in [(32,32),(64,64),(96,96),(192,192),(512,512)]: pad(s,.92).save(W+f'icon-{n}.png') if n!=32 else pad(32,.96).save(W+'icon-32.png')
SRC.save(W+'icon-1024.png')
tile(512,.62,'sq').save(W+'icon-maskable-512.png')
ap=Image.new('RGBA',(180,180),BG);ap.alpha_composite(pad(180,.80));ap.convert('RGB').save(W+'icon-180.png')
ims=[pad(s,.96) for s in (16,32,48)]
pad(48,.96).save(W+'favicon.ico',sizes=[(16,16),(32,32),(48,48)])
# android
R='/downloads/lucid-app/android/app/src/main/res/'
for name,m in {'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}.items():
    d=R+'mipmap-'+name+'/'
    tile(int(48*m),.84,'rr').save(d+'ic_launcher.png'); tile(int(48*m),.84,'round').save(d+'ic_launcher_round.png')
    pad(int(108*m),.60).save(d+'ic_launcher_foreground.png'); mono(int(108*m)).save(d+'ic_launcher_monochrome.png')
tile(512,.80,'sq').convert('RGB').save(R+'ic_launcher-playstore.png')
for f in ['ic_launcher.xml','ic_launcher_round.xml']:
    p=R+'mipmap-anydpi-v26/'+f;s=open(p).read()
    if 'monochrome' not in s: s=s.replace('</adaptive-icon>','    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n</adaptive-icon>')
    open(p,'w').write(s)
# desktop
D='/downloads/lucid-desktop/build/'
SRC.save(D+'icon-1024.png'); pad(512,.92).save(D+'icon.png')
pad(256,.94).save(D+'icon.ico',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
def png(im):
    b=io.BytesIO();im.save(b,'PNG');return b.getvalue()
ent=[]
for t,s in [(b'ic07',128),(b'ic08',256),(b'ic09',512),(b'ic10',1024)]:
    ent.append(t+struct.pack('>I',8+len(png(pad(s,.82))))+png(pad(s,.82)))
body=b''.join(ent);open(D+'icon.icns','wb').write(b'icns'+struct.pack('>I',8+len(body))+body)
os.makedirs('/downloads/lucid-desktop/www',exist_ok=True)
pad(32,.96).save('/downloads/lucid-desktop/build/tray.png'); pad(64,.96).save('/downloads/lucid-desktop/build/tray@2x.png')
print('ok')
