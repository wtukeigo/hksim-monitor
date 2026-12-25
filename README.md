# HKsim Monitor

[日本語](README.ja.md)

See how a large water Cherenkov detector sees particles. Rotate a tank lined with light sensors, read when and how strongly each one was hit, and compare the rings of light side by side. Everything runs on your own computer, offline.

![HKsim Monitor showing a ring of light in 2D and 3D](docs/screenshot-en.png)

A charged particle that moves faster than light does *in water* emits a cone of blue light, called Cherenkov light. The cone reaches the wall as a ring. Photomultiplier tubes (PMTs), which are very sensitive light sensors, record its charge and arrival time.

## Start

Download `hksim-monitor-v1.0.0.zip` from the [latest release](https://github.com/wtukeigo/hksim-monitor/releases/latest), unzip the whole folder, and open one of these:

| | What you need | What you can do |
|---|---|---|
| **Open.html** | A current browser (Safari, Chrome, Edge or Firefox) on any computer | All built-in examples and the lesson |
| **HKsim Monitor.app** | macOS 14 or later, Apple silicon or Intel | The same, plus opening your own WCSim file |

No account, network connection or physics software is needed for the examples. The app is not notarized by Apple, so macOS may block it the first time. You do not have to change any security setting: `Open.html` in the same folder shows the same examples. Keep the folder together, because `Open.html` reads its files from inside the app.

The language follows your system: Japanese if it is set to Japanese, English otherwise. Use **日本語 / English** at the top right to change it. The choice is stored only on your computer, and switching keeps your event, view and settings.

## First five minutes

Click **First 5 minutes**. Each step says what to do, what to look for and a question to think about, with an explanation you can open. Close the panel at any time and explore.

1. Find the ring of light and rotate the tank.
2. Color the dots by time and see which side was hit first.
3. Compare a sharp ring with a fuzzy one.
4. Look at two overlapping rings.
5. Find a weak flash that comes 2.2 µs later.

## What the examples are, and what they are not

| Kind | In this app | Meaning |
|---|---|---|
| **Demo light pattern** | The eight built-in examples | Light sent in straight lines from a source chosen by hand. Good for learning how to read rings, charge and time. Particle interactions, scattering and electronics are **not** calculated, and no energy is defined. |
| **Physics simulation** | Shown when you open your own WCSim file | Particles and detector response computed by [WCSim](https://github.com/WCSim/WCSim). |
| **Observed data** | None included | Records from a real detector. |

The tank is a plain cylinder with 12,618 evenly spaced PMTs. It does not reproduce the layout of any real detector. Do not use the examples to estimate event rates, resolution or particle-identification performance.

## Open your own WCSim file (optional)

This needs extra software that is not included: Python with PyROOT, and the `libWCSimRoot` dictionary built from the same WCSim version that wrote the file. The dictionary is native code, so use only one you trust.

- **Mac app**: choose **Open file**, then select the environment folders and the `.root` file.
- **Command line** (from the source folder, in your ROOT environment):

  ```bash
  export ROOT_INCLUDE_PATH=/path/to/WCSim/include/WCSim
  python3 monitor.py --root sample.root --lib /path/to/WCSim/lib/libWCSimRoot.dylib
  ```

  Then open the address it prints. On Linux the library ends in `.so`.

The file is only read, on this computer. Nothing is uploaded. The reader expects a cylinder along Z written by a version close to WCSim v1.12.34; other versions have not been tested. When the common time origin or the unit of vertex times cannot be confirmed from the file, comparisons that need them stay off. If you know them, add `--offset-ns` and `--vertex-time-unit`.

If the environment is missing or does not match, the app explains why and keeps the examples open.

## Going further

- **Now, in this edition**: observe hit time and charge, compare rings, inner and outer tank, and follow a delayed signal.
- **With your own WCSim setup**: load WCSim events you have generated yourself and compare how the light distribution changes with particle type and energy.
- **As a research extension, not included here**: in a research setting, a dedicated reader can be added to study detailed hit times, or the positions where photons convert into electron–positron pairs. That requires data you are authorized to use and a dedicated environment.

## For SK and HK researchers

If you work on Super-Kamiokande (SK) or Hyper-Kamiokande (HK) and would like to open your collaboration’s Monte Carlo (MC) data in HKsim Monitor, please contact me. I’ve prepared a separate research version for this purpose.

You can reach me through your collaboration’s internal channels or [open a GitHub issue](https://github.com/wtukeigo/hksim-monitor/issues/new). Issues are public, so please leave out data files and internal details.

## Run and build from source

The viewer needs only Python 3.9 or later:

```bash
python3 monitor.py            # then open http://127.0.0.1:8782
python3 bundle.py site        # or write a folder; open site/index.html
```

On macOS 14 or later with the Xcode Command Line Tools:

```bash
bash tests/run.sh             # also needs Node.js 22 or later
bash build.sh                 # writes dist/hksim-monitor.zip
```

`scenes.py` defines the light patterns, `wcsim.py` reads WCSim files, and `web/strings.js` holds the text in both languages, one key per pair.

Part of [hep-tools](https://github.com/wtukeigo/hep-tools), three small apps for learning particle physics.

## License and credits

The code and the built-in light patterns are under the [MIT License](LICENSE). See [THIRD_PARTY.md](THIRD_PARTY.md) for the names and formats of others.

This is an unofficial learning tool. It is not affiliated with or endorsed by the Hyper-K Collaboration or the WCSim developers.
