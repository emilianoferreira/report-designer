import fitz
from PIL import Image
for paper in ['a4','ticket-80']:
 d=fitz.open(paper+'.pdf')
 for line in ['RUC COMPRADOR','CONSUMO FINAL','e-Factura','e-Ticket','Fecha de vencimiento']:
  for rect in d[0].search_for(line):
   pix=d[0].get_pixmap(matrix=fitz.Matrix(8,8),clip=rect,colorspace=fitz.csGRAY)
   pixim=Image.frombytes('L',(pix.width,pix.height),pix.samples)
   box=pixim.point(lambda c:255 if c<128 else 0).getbbox()
   if box:print(paper,repr(line),str(rect),box,round((box[3]-box[1])*25.4/(72*8),3),'mm')
