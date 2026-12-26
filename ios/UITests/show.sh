#!/bin/sh
# Prints a small copy of a screenshot into the log, for reading a run without downloading its files
sips -Z 700 -s format jpeg -s formatOptions 45 "$1" --out /tmp/small.jpg > /dev/null 2>&1 || exit 0
echo "SHOT $(basename "$1") $(base64 -i /tmp/small.jpg | tr -d '\n')"
