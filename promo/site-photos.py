"""Cuts the real photographs on the website (public/img/photo/*.webp) from their originals.
   python promo/site-photos.py <folder with the originals>      where each came from: promo/site-photos.json"""
import cv2, numpy as np, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'public', 'img', 'photo'); C = os.path.join(HERE, 'collage', 'pics')
# name: file, middle of the cut (x, y), how much of the width it takes, size to save at
CUT = {
    # the insurance cards (and the client file at the top of the page)
    'motor': ('@car', .49, .5, .98, 900, 520), 'medical': ('medical', .55, .5, .86, 900, 520), 'life': ('life', .5, .46, .92, 900, 520), 'wiba': ('wiba', .42, .5, .84, 860, 497),
    'property': ('@house', .5, .4, 1, 900, 520), 'travel': ('@plane', .5, .52, .9, 900, 520),
    # the morning list
    'am-life': ('suit', .47, .3, .7, 640, 960), 'am-cert': ('keys', .63, .5, .5, 512, 683), 'am-val': ('mech', .62, .5, .74, 758, 681), 'am-wiba': ('shop', .66, .5, .5, 700, 930), 'am-comm': ('chase', .42, .4, .82, 720, 1000),
    # the book covers
    'v01': ('@chai', .5, .5, .4, 520, 722), 'v02': ('@clock', .5, .5, .4, 520, 722), 'v03': ('light', .4, .5, .48, 490, 680), 'v04': ('meet', .56, .5, .48, 520, 722), 'v05': ('call', .56, .5, .48, 520, 722),
    'v06': ('type', .5, .5, .48, 520, 722), 'v07': ('@hat', .42, .5, .5, 520, 722), 'v08': ('family', .6, .5, .48, 520, 722), 'v09': ('laptop', .68, .5, .48, 520, 722), 'v10': ('@key', .5, .5, .72, 520, 722), 'v11': ('desk', .66, .5, .48, 520, 722),
}
for n, (f, cx, cy, k, w, h) in CUT.items():
    im = cv2.imread(os.path.join(C, f[1:] + '.jpg') if f[0] == '@' else os.path.join(sys.argv[1], f + '.jpg')); H, W = im.shape[:2]
    cw = min(k * W, W, H * w / h); ch = cw * h / w; x = int(min(max(cx * W - cw / 2, 0), W - cw)); y = int(min(max(cy * H - ch / 2, 0), H - ch))
    c = im[y:y + int(ch), x:x + int(cw)]; w2 = min(w, c.shape[1]); c = cv2.resize(c, (w2, round(w2 * h / w)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(OUT, n + '.webp'), c, [cv2.IMWRITE_WEBP_QUALITY, 80])
# faces: Grace, and the clients on the phone's morning list
for n, f in {'grace': '24', 'brian': '00', 'njeri': '08', 'achieng': '18'}.items():
    im = cv2.imread(os.path.join(HERE, 'reel', 'people', f + '.jpg')); cv2.imwrite(os.path.join(OUT, n + '.webp'), cv2.resize(im[20:276], (120, 120), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
cv2.imwrite(os.path.join(OUT, 'baraka.webp'), cv2.resize(cv2.imread(os.path.join(sys.argv[1], 'shop.jpg'))[250:950, 1000:1700], (120, 120), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
