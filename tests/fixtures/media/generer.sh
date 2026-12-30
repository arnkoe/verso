#!/bin/sh
# Recrée les PDF et images de projection-checks.js (Ghostscript et ImageMagick 7).
set -e
cd "$(dirname "$0")"

# page LARGEUR HAUTEUR TEXTE : une page PostScript, fond coloré et texte Helvetica.
page() {
  echo "<</PageSize [$1 $2]>> setpagedevice .85 .9 1 setrgbcolor 0 0 $1 $2 rectfill"
  echo "0 setgray /Helvetica findfont $(($1 / 8)) scalefont setfont $(($1 / 10)) $(($2 / 2)) moveto ($3) show showpage"
}
pdf() {
  out=$1; shift
  gs -q -dNOPAUSE -dBATCH -sDEVICE=pdfwrite -sOutputFile="$out" "$@" -
}
page 842 595 Seule | pdf une-page.pdf
for i in 1 2 3; do page 160 90 $i; done | pdf trois-pages.pdf
{ page 595 842 Portrait; page 842 595 Paysage; page 1280 720 Large; page 200 1600 Haut; page 1600 100 Plat; } | pdf melange.pdf
for i in $(seq 1 120); do page 842 595 "Page $i"; done | pdf nombreuses.pdf
page 842 595 Secret | pdf mot-de-passe.pdf -sOwnerPassword=proprio -sUserPassword=verso -dEncryptionR=3 -dKeyLength=128
# Ouverture libre, mais copie et impression interdites.
page 842 595 Restreint | pdf restreint.pdf -sOwnerPassword=proprio -dEncryptionR=3 -dKeyLength=128 -dPermissions=-3904
# Polices non incluses : Helvetica et une police chinoise (table de caractères prédéfinie).
cat > police-absente.pdf <<'PDF'
%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R 7 0 R]/Count 2>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</Font<</F 4 0 R>>>>/Contents 5 0 R>>endobj
4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
5 0 obj<</Length 47>>stream
BT /F 100 Tf 60 280 Td (Sans police) Tj ET     
endstream endobj
7 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</Font<</F 8 0 R>>>>/Contents 9 0 R>>endobj
8 0 obj<</Type/Font/Subtype/Type0/BaseFont/STSong-Light/Encoding/UniGB-UCS2-H/DescendantFonts[10 0 R]>>endobj
9 0 obj<</Length 47>>stream
BT /F 100 Tf 60 280 Td <4E2D6587> Tj ET        
endstream endobj
10 0 obj<</Type/Font/Subtype/CIDFontType0/BaseFont/STSong-Light/CIDSystemInfo<</Registry(Adobe)/Ordering(GB1)/Supplement 2>>/DW 1000/FontDescriptor 11 0 R>>endobj
11 0 obj<</Type/FontDescriptor/FontName/STSong-Light/Flags 6/FontBBox[-25 -254 1000 880]/ItalicAngle 0/Ascent 880/Descent -120/CapHeight 880/StemV 93>>endobj
trailer<</Root 1 0 R/Size 12>>
%%EOF
PDF
cat > rotation.pdf <<'PDF'
%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]>>endobj
4 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Rotate 90>>endobj
trailer<</Root 1 0 R/Size 5>>
%%EOF
PDF
: > vide.pdf
head -c 700 une-page.pdf > tronque.pdf
echo "ceci n'est pas un PDF" > faux.pdf

# Moitié gauche rouge, moitié droite bleue : le sens se lit sur les pixels.
magick -size 400x300 xc:red \( -size 200x300 xc:blue \) -gravity east -composite -quality 90 paysage.jpg
# Orientation EXIF 6 : à afficher tournée d'un quart de tour, donc rouge en haut.
{
  printf '\377\330\377\341\000\042Exif\000\000MM\000\052\000\000\000\010\000\001'
  printf '\001\022\000\003\000\000\000\001\000\006\000\000\000\000\000\000'
  tail -c +3 paysage.jpg
} > exif-6.jpg
cp paysage.jpg majuscules.JPEG
magick paysage.jpg -colorspace CMYK cmjn.jpg
magick -size 300x200 xc:none -fill red -draw "circle 150,100 150,40" transparent.png
magick paysage.jpg simple.webp
magick -delay 20 -size 60x40 xc:red xc:blue -loop 0 anime.webp
magick -size 6000x40 xc:green allongee.png
magick -size 40x6000 xc:green haute.png
magick -size 9000x7000 xc:orange geante.png
magick -size 2x1 xc:red minuscule.png
head -c 300 paysage.jpg > tronquee.jpg
: > vide.png
echo "ceci n'est pas une image" > fausse.png
