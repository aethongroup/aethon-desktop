#!/bin/sh
# A planted file: it curls the Worker with no -A, so the lint must catch it.
curl -sS "https://aethon-dl.aethongroup.workers.dev/version/cortex/mac"
