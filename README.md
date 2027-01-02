# Galactic bar simulator

**[Open the simulator](https://guptaoum.github.io/galactic-bar-simulator/web/)** (the first view loads about 30 MB)

Watch a disk of stars grow a bar, compare our own Python code with GADGET-4 on the same galaxy, test one idea at a time in the Galaxy lab, and build your own galaxy in the browser.

![The simulator: a barred disk of stars after 4 billion years, with its side view and charts](pictures/simulator.jpg)

| View | What it is |
|---|---|
| Python simulation | our own N-body code on a cloud GPU: 1 million disk stars and 7.65 million halo particles for 10 billion years, without a bulge and with a dense one |
| GADGET-4 simulation | a smaller galaxy of the same kind, run by us in GADGET-4 for 3.5 billion years |
| Python against GADGET-4 | the same starting particles in both programs, side by side |
| Galaxy lab | 7 settings, each run three times with different random stars |
| Live sandbox | 2D gravity worked out in your browser, with a fixed halo and bulge |

Interactive 3D page in `web/`. It is only static files: no server code, nothing to install for visitors.
Three.js 0.180.0 and the font load from public CDNs, so visitors need internet.

## Video

[![Video: how a galaxy grows a bar](web/media/how-bars-form.jpg)](https://guptaoum.github.io/galactic-bar-simulator/web/media/how-bars-form.mp4)

A 100-second motion graphic on how bars form (click the picture to play, no sound). Its simulated scenes come from separate, simpler runs: a flat disk in a fixed halo. See [VIDEO_SOURCES.md](VIDEO_SOURCES.md).

## Open it on this computer

A page like this cannot be opened by double-clicking. Start a small local file server, then open http://localhost:8123

```
python -m http.server 8123 --directory web
```

## Put it somewhere else

Upload the contents of `web/` to any static host.

`web/data/gadget.bin` holds 10,000 stars and 1,000 dark-matter particles, followed through 501 snapshots of a GADGET run (1 million stars and 1 million dark-matter particles) from the IIT Kanpur bar-detection project. `web/data/gadget_more.bin` adds 20,000 more stars. The full snapshots are not in this repository.

## What is in here

| File | Job |
|---|---|
| `web/index.html` | page, styling, science text |
| `web/app.js` | 3D drawing (Three.js + GLSL shaders), timeline, controls |
| `web/media/` | the video and its cover picture |
| `web/unpack.js` | downloads and unpacks the recorded runs in a background thread |
| `web/engine.js`, `web/worker.js` | live gravity for the sandbox |
| `web/data/*.bin` | recorded runs (gzip, 16-bit positions and density maps) |
| `python/final.py` | our N-body code with a moving halo and bulge: three nested meshes, 75 pc cells near the disk (needs cupy and an NVIDIA card) |
| `python/lab.py` | the Galaxy lab runs, about 10 minutes each: `python lab.py OUT 320.4 std_11 b50_11` |
| `python/make_lab.py` | measures every lab run and writes `web/data/lab.json` |
| `python/pack_live.py`, `python/pack_stills.py` | turn a run into files for the page: moving stars, and every star at 8 moments |
| `python/draw_gadget4.py` | draws a GADGET-4 snapshot beside our run with pynbody |
| `python/simulate3d.py` | sets up the disk and measures bar, bend and thickness. Also our first code, with a fixed halo |
| `python/gpu3d.py`, `python/pack.py`, `python/pack_more.py`, `python/check_force.py` | tools for the first, fixed-halo runs, which are no longer on the page |
| `python/sandbox_check.mjs` | four sandbox galaxies: energy, spin and the published rules |
| `python/engine.test.mjs` | the same check for the sandbox (3.5%), plus test cases |
| `python/pynbody_check.py` | the measurements against pynbody (needs pynbody): `python pynbody_check.py OUT` |
| `python/read_gadget.py`, `python/pack_gadget.py` | read the GADGET snapshots (never change them) and packed `gadget.bin` |
| `python/halo_spin.py` | spin of the stars and the halo in the GADGET run |
| `gadget4/Config.sh`, `gadget4/param_s8.txt`, `gadget4/param_s9.txt` | the GADGET-4 settings, as used |
| `gadget4/start.py`, `gadget4/to_gadget.py`, `gadget4/measure.py` | the shared start, its GADGET file, and the same measurements for both programs |
| `results/all_runs.csv` | numbers from the first, fixed-halo runs |

Python only makes the recordings. The page itself is HTML and JavaScript.

## How the simulations were run

Apart from the live sandbox, the page plays recordings. The simulations behind them ran on rented cloud computers, and the results were then packed into small files.

| | Our Python code | GADGET-4 |
|---|---|---|
| Computer | 1 NVIDIA L40S GPU (AWS g6e.xlarge) | 64 CPU cores, no GPU (AWS c7a.16xlarge) |
| How gravity is worked out | particle mesh: three nested grids, solved with FFTs in CuPy | tree: nearby particles one by one, far groups together |
| Time step | the same for every particle, 0.27 million years | each particle gets its own, 5.5 million years at most |
| Softening near the disk | 75 pc | 75 pc |

GADGET-4 is the public program by Volker Springel and others, used as a reference. Our code is a separate, much smaller program, written for this project.

**The comparison, step by step**

1. `python/final.py` builds a galaxy: a disk of stars, a dark halo of 7.65 disk masses and, in one case, a dense bulge of half the disk's mass. The disk settles first.
2. `gadget4/start.py` takes a smaller random sample of it: 200,000 stars, 800,000 halo particles and, with the bulge, 100,000 bulge stars.
3. Both programs start from that same file and run for 3.5 billion years.
4. `gadget4/measure.py` measures both in the same way, every 6.6 million years. The pictures were drawn with pynbody.

The large galaxies (1 million stars, 7.65 million halo particles, 10 billion years) ran only in our Python code, about 75 and 80 minutes. Their energy changed by 0.05% or less.

**Repeat the GADGET-4 run**

`gadget4/` holds the settings we used: `Config.sh`, and one parameter file each without a bulge (`param_s8.txt`) and with one (`param_s9.txt`). We used GADGET-4 commit `c64a4a2` on Ubuntu. From the `gadget4` folder, without the bulge:

```
EK=.0225 python start.py nobulge s8      # needs cupy and an NVIDIA card
python to_gadget.py s8                   # needs h5py
git clone https://gitlab.mpcdf.mpg.de/vrs/gadget4 code && git -C code checkout c64a4a2
echo 'SYSTYPE="Generic-gcc"' > code/Makefile.systype
mkdir -p run_s8/output && cp Config.sh run_s8/ && cp param_s8.txt run_s8/param.txt
make -C code -j DIR=../run_s8
(cd run_s8 && mpirun -np 64 ./Gadget4 param.txt)
python measure.py gadget4 s8 run_s8/output
EK=.0225 python measure.py ours s8       # the same start in our code
```

On Ubuntu the compiler also had to be told where HDF5 is: `export CPATH=/usr/include/hdf5/serial LIBRARY_PATH=/usr/lib/x86_64-linux-gnu/hdf5/serial`. For the dense bulge use `dense` and `s9`.

## Our code against GADGET-4

Same starting particles (200,000 stars, 800,000 halo particles, no bulge), 3.5 billion years:

| | Our code | GADGET-4 |
|---|---|---|
| Steady bar from (billion years) | 0.55 | 0.63 |
| Bar strength inside 6 kpc at the end | 0.35 | 0.39 |
| Turning rate at 1 billion years (km/s per kpc) | 27 | 31 |
| Turning rate at the end | 17 | 18 |
| Thickness at the end (kpc) | 0.65 | 0.63 |
| Spin lost by the stars | 13% | 12% |
| Biggest bend (kpc) | 0.012 | 0.040 |

Without a bulge the bars agree well at the end. Around 1 billion years ours is stronger and slower, in this pair and in an earlier one. The size of the bend differs, but our own repeats differ by even more.

![No bulge after 3.16 billion years: our Python code on the left, GADGET-4 on the right, from above and from the side](pictures/python_and_gadget4_no_bulge.jpg)

We also did this with a dense bulge of 100,000 moving stars, half the disk’s mass:

| | Our code | GADGET-4 |
|---|---|---|
| Steady bar from | 1.22 billion years | 1.68 |
| Bar strength inside 6 kpc, at the end | 0.43 | 0.36 |
| Turning rate at the end | 34 km/s per kpc | 39 |
| Thickness at the end | 0.53 kpc | 0.50 |
| Spin lost by the stars | 6.5% | 4.9% |
| Biggest bend | 0.006 kpc | 0.007 |

With the dense bulge the match is looser. Both programs agree that the bar comes late, turns fast and barely bends, but GADGET-4’s bar starts later and ends weaker. Three more runs of ours with other random stars started between 1.18 and 1.73 billion years, so the later start can be chance; their bars ended stronger, 0.39 to 0.43, and turned more slowly, at 32 to 36. Energy in that GADGET-4 run changed by at most 0.6%. With one GADGET-4 run we cannot say which program is closer to the truth.

![Dense bulge after 3.16 billion years: our Python code on the left, GADGET-4 on the right, from above and from the side](pictures/python_and_gadget4_dense_bulge.jpg)

## What the Galaxy lab found

We ran seven settings three times each, with different random stars, for 3.5 billion years. Lowest and highest of the three runs:

| Setting | Steady bar from, billion years | Bar strength inside 6 kpc at the end | Turning rate at the end, km/s per kpc | Biggest bend, kpc |
|---|---|---|---|---|
| Standard: no bulge, Q 1.3 | 0.60 to 0.70 | 0.36 to 0.41 | 17 | 0.067 to 0.086 |
| Bulge 10% | 0.57 to 0.91 | 0.36 to 0.37 | 23 to 24 | 0.051 to 0.082 |
| Bulge 25% | 0.87 to 0.99 | 0.43 to 0.50 | 25 to 28 | 0.010 to 0.049 |
| Bulge 50% | 1.18 to 1.73 | 0.39 to 0.43 | 32 to 36 | 0.006 |
| Warm disk, Q 1.8 | 0.80 to 1.01 | 0.33 to 0.34 | 14 | 0.10 to 0.13 |
| Hot disk, Q 2.4 | 1.74 to 2.00 | 0.38 to 0.41 | 15 to 16 | 0.05 to 0.20 |
| Spinning halo | 0.37 to 0.87 | 0.20 to 0.28 | 27 to 29 | 0.013 to 0.014 |

- A bigger bulge delayed the bar but did not stop it or weaken it. The bar turned faster and bent less.
- Hotter disks also grew bars, only later. The disk with Q 2.4 needed almost three times as long as the standard one.
- In a spinning halo the bar ended weaker in all three runs.
- The bend changes a lot from run to run, so one run says little about it. That is also why the difference in bend with GADGET-4 above proves nothing.

These are small simulations: three runs show a trend, not a law. They cover one kind of galaxy, without gas.

## Not certain

- Each 10-billion-year galaxy was run once, so small differences between them may be chance.
- Our large dense-bulge galaxy grew a bar, 1 billion years later than the one without a bulge, in one run of each.
- Part of the disk thickening is numerical (few, heavy stars), see Sellwood 2013.
- There is no gas, no star formation and no black hole. Colours show where stars began, not their real colour.

## Project data: 501 GADGET snapshots

Kept apart from the general simulator, and **not** one of our simulations. It is a recording made from 501 snapshots of a GADGET run from the IIT Kanpur bar-detection project. To open it, press "The science" on the page, scroll to the end and open "Project data". In that run the halo has no spin at the start. By 9.78 billion years it has gained the spin the stars lost, to within 1%.

## Sources

Read in the parts used here, unless marked abstract only.

| Paper | Used for |
|---|---|
| Li and others 2023, [arXiv 2211.01391](https://arxiv.org/abs/2211.01391) (abstract) | resonances as the cause of buckling |
| Sellwood & Gerhard 2020, [arXiv 2005.05184](https://arxiv.org/abs/2005.05184) (abstract) | three ways bars thicken |
| Łokas 2019, [arXiv 1906.03916](https://arxiv.org/abs/1906.03916) (abstract) | anatomy of a buckling bar |
| Sellwood & Masters 2022, [arXiv 2110.05615](https://arxiv.org/abs/2110.05615) | Toomre's Q and swing amplification |
| Sellwood & Wilkinson 1993, [astro-ph/0608665](https://arxiv.org/abs/astro-ph/0608665) | the feedback loop that grows a bar |
| Athanassoula 2003, [astro-ph/0302519](https://arxiv.org/abs/astro-ph/0302519) (abstract) | bars giving spin to the halo |
| Sellwood 2016, [arXiv 1601.03406](https://arxiv.org/abs/1601.03406) (abstract, introduction) | fixed against moving halos |
| Jang & Kim 2023, [arXiv 2211.16816](https://arxiv.org/abs/2211.16816) | no bars with massive, compact bulges |
| Jang & Kim 2024, [arXiv 2406.08823](https://arxiv.org/abs/2406.08823) | bars with a bulge thicken without buckling |
| Sellwood 2013, [arXiv 1303.4919](https://arxiv.org/abs/1303.4919) | numerical thickening of simulated disks |
| Springel 2005, [astro-ph/0505010](https://arxiv.org/abs/astro-ph/0505010) | GADGET |
| Springel and others 2021, [arXiv 2010.03567](https://arxiv.org/abs/2010.03567) (abstract) | GADGET-4 |
