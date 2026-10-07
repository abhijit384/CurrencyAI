"""Resize the user-supplied logo only; do not synthesize or redraw branding."""
from PIL import Image, ImageOps
from pathlib import Path
import shutil
root = Path(__file__).resolve().parents[1]
source = Path('C:/Users/Abhijit/Downloads/icon.jpeg')
shutil.copyfile(source, root/'assets/images/currencyai-logo-source.jpeg')
original = ImageOps.exif_transpose(Image.open(source)).convert('RGB')
def icon(size, padding=.13):
    canvas = Image.new('RGB', (size,size), '#07110d')
    logo = ImageOps.contain(original,(round(size*(1-padding*2)),round(size*(1-padding*2))),Image.Resampling.LANCZOS)
    canvas.paste(logo,((size-logo.width)//2,(size-logo.height)//2))
    return canvas
for name in ['icon.png','android-icon-foreground.png','favicon.png']:
    icon(1024,.18 if name=='android-icon-foreground.png' else .13).save(root/'assets/images'/name)
for name,size in [('icon-192.png',192),('icon-512.png',512),('apple-touch-icon.png',180),('favicon-32.png',32),('favicon-16.png',16)]:
    icon(size).save(root/'web/public'/name)
icon(256).save(root/'web/public/favicon.ico',sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
for density,size in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    folder=root/'android/app/src/main/res'/('mipmap-'+density)
    for name in ['ic_launcher.webp','ic_launcher_round.webp']:
        icon(size).save(folder/name,format='WEBP',lossless=True)
    icon(round(size*108/48),.18).save(folder/'ic_launcher_foreground.webp',format='WEBP',lossless=True)
print('Prepared mobile, Android launcher, favicon, PWA and Apple touch icons from the supplied image.')
