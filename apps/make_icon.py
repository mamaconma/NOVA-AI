# Local icon renderer, no external packages.
import math, struct, zlib, sys
n=int(sys.argv[2]);out=sys.argv[1]
poly=[(96,20),(108,73),(151,41),(127,91),(180,96),(127,108),(151,151),(108,127),(96,180),(84,127),(41,151),(65,108),(12,96),(65,91),(41,41),(84,73)]
def inside(x,y):
    c=False
    for i,(a,b) in enumerate(poly):
        p,q=poly[i-1]
        if (b>y)!=(q>y) and x<(p-a)*(y-b)/(q-b)+a: c=not c
    return c
raw=b''.join(b'\0'+b''.join(bytes((169,148,255) if inside((x+.5)*192/n,(y+.5)*192/n) else (23,25,32)) for x in range(n)) for y in range(n))
def chunk(k,v): return struct.pack('>I',len(v))+k+v+struct.pack('>I',zlib.crc32(k+v)&0xffffffff)
open(out,'wb').write(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))
