#!/bin/bash
# usage: run.sh TEST RESULT    Runs one test. Cloud simulators sometimes can't start the test runner at all;
# only that is tried again. A test that started and failed has failed.
for n in 1 2 3; do
  rm -rf "$2"
  xcodebuild test-without-building -collect-test-diagnostics never -project ios/UITests/UITests.xcodeproj -scheme UITests -destination "id=$SIM" -derivedDataPath /tmp/ui -only-testing:"UITests/Tests/$1" -resultBundlePath "$2" 2>&1 | tee /tmp/run.txt
  code=${PIPESTATUS[0]}
  [ "$code" = 0 ] && exit 0
  grep -q "Test Case .* started" /tmp/run.txt && exit "$code"
  grep -q "failed to initialize for UI testing" /tmp/run.txt || exit "$code"
  echo "The test runner didn't start (try $n)"; sleep 30
done
exit 1
