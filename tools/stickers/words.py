"""The shapes of the words in words.json, from the font Marhey (Open Font License, github.com/google/fonts, ofl/marhey), at weight 700,
   so that a sticker needs no font. 100 units are one em, y goes down, like the words that are there already.
     pip install fonttools uharfbuzz      (only for this)
     python3 tools/stickers/words.py Marhey.ttf 700 "كلمة" "كلمة أخرى" > new.json      then add new.json to words.json"""
import sys, json, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
font_path, wght, *texts = sys.argv[1:]
wght=float(wght)
data=open(font_path,'rb').read()
face=hb.Face(data); f=hb.Font(face); f.set_variations({'wght':wght})
tt=TTFont(font_path)
from fontTools.varLib.instancer import instantiateVariableFont
tt=instantiateVariableFont(tt,{'wght':wght})
gs=tt.getGlyphSet(); order=tt.getGlyphOrder(); upem=tt['head'].unitsPerEm; k=100/upem
out={}
for t in texts:
    buf=hb.Buffer(); buf.add_str(t); buf.guess_segment_properties(); hb.shape(f,buf,{})
    x=0; pen=SVGPathPen(gs, ntos=lambda v: ('%.1f'%v).rstrip('0').rstrip('.')); bp=BoundsPen(gs)
    # RTL: hb gives visual order left->right
    for info,pos in zip(buf.glyph_infos,buf.glyph_positions):
        g=order[info.codepoint]
        tr=(k,0,0,-k,(x+pos.x_offset)*k,-pos.y_offset*k)
        gs[g].draw(TransformPen(pen,tr)); gs[g].draw(TransformPen(bp,tr))
        x+=pos.x_advance
    b=bp.bounds
    out[t]={'d':pen.getCommands(),'box':[round(b[0],1),round(b[1],1),round(b[2],1),round(b[3],1)]}
    print(t,out[t]['box'],file=sys.stderr)
json.dump(out,sys.stdout,ensure_ascii=False)
