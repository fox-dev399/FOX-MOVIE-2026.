#!/usr/bin/env bash
# FOX MOVIE — génération des médias de démonstration (libres de droits, produits localement).
# Produit : public/media/ident-720.mp4, ident-480.mp4, hls/master.m3u8 (720p/480p + audio fr/en/es)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/public/media"
TMP="$(mktemp -d)"
FONT="/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
FONT2="/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
mkdir -p "$OUT/hls/v720" "$OUT/hls/v480" "$OUT/hls/a_fr" "$OUT/hls/a_en" "$OUT/hls/a_es"

# ---------- 1. Visuel de fond 1280x720 ----------
convert -size 1280x720 radial-gradient:'#3a2a0e'-'#050403' \
  -seed 7 -attenuate 0.25 +noise Gaussian "$TMP/bg0.png"

# halo doré
convert -size 1280x720 xc:black -fill '#d4a23c' -draw "circle 640,360 640,120" -blur 0x120 "$TMP/halo.png"
convert "$TMP/bg0.png" "$TMP/halo.png" -compose screen -composite "$TMP/bg1.png"
convert "$TMP/bg1.png" -fill black -colorize 55% "$TMP/bg1.png" 2>/dev/null || true

# cadre doré
convert "$TMP/bg0.png" \
  -stroke '#c9a24a' -strokewidth 3 -fill none -draw "rectangle 36,36 1244,684" \
  -stroke '#8a6a24' -strokewidth 1 -fill none -draw "rectangle 48,48 1232,672" \
  "$TMP/frame.png"
convert "$TMP/bg0.png" "$TMP/halo.png" -compose screen -composite \
  -fill black -colorize 45% "$TMP/framed.png"
convert "$TMP/framed.png" "$TMP/frame.png" -compose over -composite "$TMP/base.png"

# wordmark + slogan
convert "$TMP/base.png" \
  -font "$FONT" -pointsize 132 -kerning 10 -gravity center -fill '#2a1c05' -annotate +4+4 'FOX MOVIE' \
  -fill '#e9c56b' -annotate +0+0 'FOX MOVIE' \
  -font "$FONT2" -pointsize 30 -kerning 8 -fill '#d8b871' -annotate +2-130 'T H E   W O R L D   O F   E N T E R T A I N M E N T' \
  -font "$FONT2" -pointsize 20 -kerning 5 -fill '#bda15e' -annotate +1+150 'STREAMING MONDIAL  ·  100 % GRATUIT' \
  -fill '#e9c56b' -draw "polygon 640,150 646,166 662,166 649,176 654,192 640,182 626,192 631,176 618,166 634,166" \
  "$TMP/ident.png"

# reflet doré mobile
convert -size 420x720 gradient:'#00000000-#ffe9a8-#00000000' -rotate 18 "$TMP/sheen_raw.png" 2>/dev/null || \
convert -size 420x720 gradient:'#00000000-#ffe9a8-#00000000' "$TMP/sheen_raw.png"
convert "$TMP/sheen_raw.png" -alpha set -channel A -evaluate multiply 0.30 +channel -background none -gravity center -extent 900x720 "$TMP/sheen.png" 2>/dev/null || cp "$TMP/sheen_raw.png" "$TMP/sheen.png"

# ---------- 2. Vidéo animée 30 s ----------
ffmpeg -hide_banner -loglevel error -y \
  -loop 1 -framerate 30 -t 30 -i "$TMP/ident.png" \
  -loop 1 -framerate 30 -t 30 -i "$TMP/sheen.png" \
  -filter_complex "[0:v]scale=1280:720,format=yuv420p[bg];[1:v]scale=520:720,format=rgb24,colorchannelmixer=rr=1:gg=0.92:bb=0.62[sh];[bg][sh]overlay=x='-560+mod(t*110,2200)':y=0:format=auto,noise=alls=5:allf=t,vignette=PI/5,fade=t=in:st=0:d=1.2,fade=t=out:st=28.2:d=1.8,format=yuv420p[v]" \
  -map "[v]" -c:v libx264 -preset medium -crf 23 -profile:v main -g 60 -keyint_min 60 -sc_threshold 0 -movflags +faststart "$TMP/master720.mp4"

ffmpeg -hide_banner -loglevel error -y -i "$TMP/master720.mp4" \
  -c:v libx264 -preset medium -crf 26 -profile:v baseline -level 3.0 -vf scale=854:480 -g 60 -movflags +faststart "$TMP/master480.mp4"

# ---------- 3. Pistes audio (3 langues, timbres distincts) ----------
make_audio() { # $1=freq $2=out
  ffmpeg -hide_banner -loglevel error -y -f lavfi \
    -i "aevalsrc='0.22*(sin(2*PI*$1*t)+0.55*sin(2*PI*($1*1.25)*t)*sin(2*PI*0.25*t)+0.4*sin(2*PI*($1*1.5)*t)+0.25*sin(2*PI*($1*0.5)*t))*min(1\,t/1.5)*min(1\,(30-t)/2)':s=48000:d=30" \
    -c:a aac -b:a 96k -ar 48000 -ac 2 "$2"
}
make_audio 220 "$TMP/fr.m4a"
make_audio 261.63 "$TMP/en.m4a"
make_audio 293.66 "$TMP/es.m4a"

# ---------- 4. Sorties MP4 (audio FR) ----------
ffmpeg -hide_banner -loglevel error -y -i "$TMP/master720.mp4" -i "$TMP/fr.m4a" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 96k -shortest -movflags +faststart "$OUT/ident-720.mp4"
ffmpeg -hide_banner -loglevel error -y -i "$TMP/master480.mp4" -i "$TMP/fr.m4a" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 96k -shortest -movflags +faststart "$OUT/ident-480.mp4"

# ---------- 5. HLS ----------
H="$OUT/hls"
seg_hls() { # $1=input $2=dir
  ffmpeg -hide_banner -loglevel error -y -i "$1" -c copy -hls_time 5 -hls_playlist_type vod -hls_list_size 0 \
    -hls_segment_filename "$2/seg_%03d.ts" "$2/index.m3u8"
}
ffmpeg -hide_banner -loglevel error -y -i "$TMP/master720.mp4" -c:v copy -an -hls_time 5 -hls_playlist_type vod -hls_list_size 0 -hls_segment_filename "$H/v720/seg_%03d.ts" "$H/v720/index.m3u8"
ffmpeg -hide_banner -loglevel error -y -i "$TMP/master480.mp4" -c:v copy -an -hls_time 5 -hls_playlist_type vod -hls_list_size 0 -hls_segment_filename "$H/v480/seg_%03d.ts" "$H/v480/index.m3u8"
ffmpeg -hide_banner -loglevel error -y -i "$TMP/fr.m4a" -c:a copy -vn -hls_time 5 -hls_playlist_type vod -hls_list_size 0 -hls_segment_filename "$H/a_fr/seg_%03d.ts" "$H/a_fr/index.m3u8"
ffmpeg -hide_banner -loglevel error -y -i "$TMP/en.m4a" -c:a copy -vn -hls_time 5 -hls_playlist_type vod -hls_list_size 0 -hls_segment_filename "$H/a_en/seg_%03d.ts" "$H/a_en/index.m3u8"
ffmpeg -hide_banner -loglevel error -y -i "$TMP/es.m4a" -c:a copy -vn -hls_time 5 -hls_playlist_type vod -hls_list_size 0 -hls_segment_filename "$H/a_es/seg_%03d.ts" "$H/a_es/index.m3u8"

cat > "$H/master.m3u8" <<'EOF'
#EXTM3U
#EXT-X-VERSION:4
#EXT-X-INDEPENDENT-SEGMENTS
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Français",LANGUAGE="fr",DEFAULT=YES,AUTOSELECT=YES,URI="a_fr/index.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",LANGUAGE="en",DEFAULT=NO,AUTOSELECT=YES,URI="a_en/index.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Español",LANGUAGE="es",DEFAULT=NO,AUTOSELECT=YES,URI="a_es/index.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=1180000,AVERAGE-BANDWIDTH=980000,RESOLUTION=1280x720,CODECS="avc1.4d401f,mp4a.40.2",AUDIO="aud"
v720/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=680000,AVERAGE-BANDWIDTH=560000,RESOLUTION=854x480,CODECS="avc1.42c01e,mp4a.40.2",AUDIO="aud"
v480/index.m3u8
EOF

rm -rf "$TMP"
du -sh "$OUT"; find "$OUT" -type f | wc -l
