<p align="center">
  <img src="icons/icon.svg" width="80" alt="WebLab to Markdown icon">
</p>

<h1 align="center">WebLab to Markdown</h1>

<p align="center">
  A Firefox extension that saves every question in a TU Delft WebLab folder as one Markdown file.
</p>

<p align="center">
  <a href="https://addons.mozilla.org/firefox/addon/weblab-to-markdown/"><b>Install from Firefox Add-ons</b></a>
</p>

<p align="center">
  <img src="docs/popup.png" width="330" alt="The extension popup, with two checkboxes and a Download .md button">
</p>

[WebLab](https://weblab.tudelft.nl/) shows assignments page by page. This extension collects a whole folder, including its subfolders, into a single `.md` file that you can search, print, annotate or open in a notes app such as Obsidian.

> [!NOTE]
> This is an unofficial student project. It is not affiliated with or endorsed by TU Delft or the WebLab team.

## What gets exported

| In WebLab | In the Markdown file |
| --- | --- |
| Multiple choice questions | Checkbox lists (`- [ ] True`) |
| Open questions | Full question text |
| Programming questions | Description plus the Solution, Test and Library code |
| Formulas | LaTeX (`$...$` and `$$...$$`) |
| Tables | Markdown tables |
| Images | Built into the file, or kept as links |
| Your saved answers | Left out unless you turn them on |

If you have saved code in a programming question's Solution tab, your version is the one exported, even when saved answers are turned off.

### Example

The Markdown file on the left, and the same file in a Markdown viewer on the right. The questions are made up.

![An exported Markdown file next to its rendered version](docs/example.png)

## Install

Requires Firefox 142 or newer on a computer.

**[Install from Firefox Add-ons](https://addons.mozilla.org/firefox/addon/weblab-to-markdown/)** (recommended): open the page and click **Add to Firefox**. Updates install automatically.

### Install from a file

1. Download the `.xpi` file from the [latest release](https://github.com/Kl0th0/WebLab-to-Markdown/releases/latest).
2. Open `about:addons` in Firefox.
3. Click the gear icon, choose **Install Add-on From File** and select the `.xpi`.

## Use

1. Sign in to [WebLab](https://weblab.tudelft.nl/) and open an assignment folder.
2. Click the extension's icon in the toolbar.
3. Choose your options and click **Download .md**.

| Option | Default | What it does |
| --- | --- | --- |
| Put images inside the file | On | The file works offline but is larger. When off, images are links that need a WebLab sign-in. |
| Include my saved answers | Off | Ticks your chosen options and adds your written answers. Leave it off to practise from the file. |

### Troubleshooting

- **"Open a WebLab folder first":** if a folder is already open, reload the page. This happens when the page was opened before the extension was installed.
- **"Open an assignment folder in WebLab first":** you are on another WebLab page, such as a course overview. Open an assignment or folder.
- **"Are you still signed in?":** your WebLab session has probably expired. Sign in again and retry.

## Privacy and safety

- **Read-only:** it only requests WebLab's view pages, so an export never starts, saves or submits an assignment.
- **No data collection:** the file is created in your browser, and nothing is sent to a third party.
- **Limited access:** it only runs on `weblab.tudelft.nl`. Its one other permission, `storage`, remembers your two options.

## Limitations

- Correct answers and feedback on graded work are not exported.
- It reads WebLab's page structure, so a WebLab redesign may break it.

## Please don't share exported files

The questions belong to TU Delft and the course staff. Use exports for your own study, and don't publish them or commit them to a repository.

## Project structure

| File | Purpose |
| --- | --- |
| `manifest.json` | Extension settings and permissions |
| `weblab.js` | Finds the questions in a folder and writes the file |
| `markdown.js` | Converts HTML to Markdown |
| `content.js` | Runs the export on the WebLab page |
| `popup.html`, `popup.js` | The toolbar popup |

There is no build step. To run your own copy:

1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on** and select `manifest.json`.

After editing a file, click **Reload** next to the extension. Firefox removes temporary add-ons when it restarts.

## Credits

Inspired by [WebLab-TUD-DL](https://github.com/emre9690/WebLab-TUD-DL) for Chrome by [emre9690](https://github.com/emre9690). This is a separate Firefox version with its own code.