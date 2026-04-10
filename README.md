# voice-agent-web

Talking to a model in the browser, the dumb way: mic -> energy VAD -> SpeechRecognition ->
websocket -> LLM (streamed) -> speechSynthesis, one sentence at a time. Talk over it and it
shuts up (barge-in).

Sketch. Works in Chrome with the mock provider. Firefox has no SpeechRecognition, use the
text box.

## run

    npm ci
    npm run server    # ws on 127.0.0.1:8787/ws, mock provider unless .env says otherwise
    npm run dev       # vite on :5173, proxies /ws to the server

Open http://localhost:5173, hit start, allow the mic. Headphones help a lot, see TODO.

Real model: `cp .env.example .env`, set `LLM_PROVIDER=openai` plus `LLM_BASE_URL` / `LLM_MODEL`
(anything OpenAI-compatible, local or not). Haven't tried it against a real one much.

`npm run poke -- "tell me a long story"` talks to the server without a browser.
`--cancel-after 800` to test the interrupt path.

## latency columns

- stt: VAD says you stopped -> chrome hands over the final transcript (can be negative)
- ttft: request sent -> first token, as seen by the browser
- llm: same thing measured on the server, provider only
- tts: first token -> first sentence actually starts playing
- total: you stop talking -> it starts talking

## TODO

- [ ] echo. without headphones recognition transcribes the bot and sends it back as a question
- [ ] VAD in an AudioWorklet instead of setInterval
- [ ] floor adaptation is slow when the room gets louder mid-sentence
- [ ] split long sentences at commas, LLMs love 40-word sentences
- [ ] something better than chrome's SpeechRecognition (which ships your audio off to google anyway)
- [ ] serve dist/ from the ws server so it's one process
- [ ] send interim transcripts early, start generating before the final one
- [ ] tests
