#!/bin/sh
# Runs on the phone (adb shell sh /data/local/tmp/vb/phone_bench.sh). Times offline voice and listening models
# on the phone's own CPU. Nothing is shown on screen and nothing is played.
cd /data/local/tmp/vb
export LD_LIBRARY_PATH=/data/local/tmp/vb/lib
T=${THREADS:-4}
mkdir -p out/phone
i=0
while IFS='|' read -r id text; do
  [ -z "$id" ] && continue
  for v in piper-hi piper-hi-int8; do
    d=$(ls -d models/$v/*/ | head -1)
    echo "== tts $v $id threads=$T"
    ./bin/tts1138 --vits-model=$(ls ${d}*.onnx) --vits-tokens=${d}tokens.txt --vits-data-dir=${d}espeak-ng-data \
      --num-threads=$T --output-filename=out/phone/$v-$id.wav "$text" 2>&1 | grep -E "Elapsed|Audio duration|Real-time"
  done
done < data/hi-sentences.txt

for m in indicconformer-hi omni300m; do
  for w in data/hi-1.wav data/hi-2.wav data/hi-3.wav; do
    echo "== stt $m $w threads=$T"
    if [ $m = omni300m ]; then
      d=$(ls -d models/omni300m/*/ | head -1)
      ./bin/sherpa-onnx-offline --omnilingual-asr-model=${d}model.int8.onnx --tokens=${d}tokens.txt --num-threads=$T $w 2>&1 | grep -E "Elapsed|Real time"
    else
      ./bin/sherpa-onnx-offline --nemo-ctc-model=models/indicconformer/indicconformer-hi.int8.onnx --tokens=models/indicconformer/indicconformer-tokens.txt \
        --num-threads=$T $w 2>&1 | grep -E "Elapsed|Real time"
    fi
  done
done
echo "== done"
