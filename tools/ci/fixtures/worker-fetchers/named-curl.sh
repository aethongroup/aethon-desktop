#!/bin/sh
# A planted file: it curls the Worker and names itself, so the lint must pass it.
curl -sS -A 'aethon-fixture/1' "https://aethon-dl.aethongroup.workers.dev/version/cortex/mac"
