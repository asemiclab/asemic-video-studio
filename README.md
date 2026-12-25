# Asemic Video Studio 4.1.0

**[Русский](README.ru.md)** · [Download](https://github.com/asemiclab/asemic-video-studio/releases/tag/v4.1.0) · [License](LICENSE) · [Brand](BRAND.md)

A Codex skill for planning a film, editing footage locally and reviewing individual takes in a browser. Use it for a personal film, a class project or a walkthrough of your own app.

**Free for non-commercial use only.** Get separate written permission from Asemic Lab before using it for advertising, monetized content, paid work or resale. Third-party services may charge separately.

![A frame from the lighting control demo](demo/01.jpg)

## Try it in a minute

Download the release ZIP, extract it and open **demo/studio.html** in a browser with H.264 playback. Keep the entire folder together. No account, server or installation is required to watch the demo.

1. Choose shot **02**, then **Сравнение** (Compare). A shows the room. B zooms in on the control.
2. Use **Пуск** (Play), step a frame and select **Выбрать A** (Choose A).
3. Add a comment with **Добавить** and save a JSON file with **Экспорт решений**. Browser storage depends on local file permissions. Export before moving files or clearing browser data.
4. Switch to **Фильм** (Film) to see the last render. Selecting a take does not re-render it.

The four-second demo intentionally contains silence and still intervals. Its quality report flags both for review. The studio controls, reference files and some command messages are in Russian. Onboarding and user guides are available in English and Russian. Codex can answer in your language.

## Install

Use [Node.js](https://nodejs.org/) 24.2+ or 22.18+ on the 22.x line. Extract the archive first. Run commands in the directory containing this README.

| Platform | Start the guided installation |
| --- | --- |
| Windows | Double-click `install.cmd` or run `node install.mjs --setup` |
| macOS / Linux | Run `sh install.sh` or `node install.mjs --setup` |

The installer verifies the skill files, copies the skill to [the Codex user skills directory](https://developers.openai.com/codex/skills/) `~/.agents/skills/asemic-video-studio` and checks local tools. No dependency downloads or system-wide changes. For an unattended install run `node install.mjs`. For a custom destination pass `--skills-dir "/absolute/path/to/skills"`. Existing copies require explicit `--update`. Check the printed backup path before removing old files.

Open Codex, restart it if the skill is missing, and send this message.

> $asemic-video-studio Check my tools and help me make a four-second practice film. Keep everything local and show me two takes. Ask before spending money.

## Choose the tools you need

| Task | Requirements |
| --- | --- |
| Planning in Codex | Codex with the skill installed |
| Review HTML, inspect a project, import decisions | Node only to build or import. A browser to review |
| Cut, animatic, export, quality checks | FFmpeg with libx264 and AAC, and FFprobe |
| Tracking and reframing | Python 3.10+ with NumPy and opencv-python-headless |
| Local browser capture | Tracking dependencies, Playwright and Edge on Windows or Playwright Chromium on macOS/Linux |
| Speech recognition | Python, NumPy, sherpa-onnx and your own compatible local transducer model |
| New AI footage | Your own authorized provider, model availability, budget and approval |

See [FFmpeg downloads](https://ffmpeg.org/download.html). Put the executables on PATH or specify absolute paths in setup. If you use Python, activate a dedicated virtual environment and install just the packages for your task. For capture, for example, run `python -m pip install numpy opencv-python-headless playwright`. For Chromium run `python -m playwright install chromium`. These optional steps use the network. The installer does not bundle browsers, models, API credentials or media tools.

## Check, configure and update

~~~sh
node install.mjs --check
node asemic-video-studio/scripts/setup.mjs doctor
node asemic-video-studio/scripts/setup.mjs
node install.mjs --update
~~~

`doctor --require-edit` exits with code 2 if editing tools are missing. Package discovery alone cannot verify a working browser, speech model or cloud balance. Manual settings are in `~/.config/asemic-video-studio/settings.json`. Override the folder with `AVS_CONFIG_DIR`. The variables `AVS_FFMPEG`, `AVS_FFPROBE` and `AVS_PYTHON` take priority over saved paths, followed by PATH and standard locations. Keep secrets out of settings and reports. The command `node asemic-video-studio/scripts/setup.mjs configure --lang en` saves a profile. Add `--replace` to change it.

To uninstall, move the installed skill folder out of the skills directory. Optionally remove your settings and backups after inspecting them. Store films outside the installation folder.

## Make your own copy of the demo

~~~sh
node demo.mjs my-film
node asemic-video-studio/scripts/studio.mjs inspect my-film/project.json
~~~

Open **my-film/studio.html** and export decisions. Save the downloaded file as **my-film/decisions.json**. Build a fresh project file and render using FFmpeg.

~~~sh
node asemic-video-studio/scripts/studio.mjs choose my-film/project.json my-film/revised.json my-film/decisions.json
node asemic-video-studio/scripts/studio.mjs cut my-film/revised.json my-film/revised.mp4
node asemic-video-studio/scripts/qc.mjs my-film/revised.mp4 - my-film/qc.json
~~~

Use new output names each time. The review version includes file modification times. Create the working copy **before** exporting decisions. If media changed, rebuild with `node asemic-video-studio/scripts/studio.mjs review my-film/project.json my-film/check.html` and review again. Review HTML contains project details, comments and potentially costs. Inspect it and the referenced files before sharing. Only open trusted projects. The local studio makes no network requests. Online generation is separate and requires authorization.

## Verification

Run `node tests/portable.mjs` for install, backup, profile and demo checks. Run `node tests/avs-acceptance.mjs` with FFmpeg, FFprobe, Python, NumPy and OpenCV. Run `python tests/avs-review.py demo/studio.html tmp/ui` with Playwright and its browser for the interactive test. Tests write to `tmp/`. After intentionally changing the skill, review the diff and regenerate its checksum list with `node tests/manifest.mjs`. The list detects accidental changes and does not authenticate the publisher.

[Skill instructions](asemic-video-studio/SKILL.md) · [Project format](asemic-video-studio/references/project.md) · [Local editing](asemic-video-studio/references/local.md) · [Media tools](asemic-video-studio/references/tools.md) · [Cloud approval](asemic-video-studio/references/cloud.md)
