#!/bin/sh
# sh tools/strip.sh <folder> <crop x,y,w,h> <scale> <columns> <width of one>   a sheet of the same part of every picture in a folder
mkdir -p "$1/c"
for f in "$1"/0*.jpg; do python -I tools/crop.py "$f" "$1/c/$(basename "$f" .jpg).png" "$2" "$3"; done
python -I tools/sheet.py "$1/sheet.png" "$4" "$5" "$1"/c/0*.png
