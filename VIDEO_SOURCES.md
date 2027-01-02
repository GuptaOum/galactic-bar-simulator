# Sources for the video "How a galaxy grows a bar"

How far each one was read is stated, because most were read in the sections that matter here, not cover to cover.

| Source | Read | What it supports in the video |
|---|---|---|
| Sellwood & Masters 2022, *Spirals in Galaxies*, [arXiv 2110.05615](https://arxiv.org/abs/2110.05615) | Sections 4.2 and 4.4 | κ is the epicycle frequency. Q measures local stability against ring-shaped (axisymmetric) disturbances. A leading ripple is amplified over 100 times at Q = 1.2 but under 10 times at Q = 2 (flat rotation curve, best wavelength). The bar mode is a wave reflecting off the centre and amplified at corotation. An inner Lindblad resonance (ILR) absorbs weak waves, and a dense centre always has one. Strong disturbances can overwhelm it. |
| Sellwood & Wilkinson 1993, *Dynamics of Barred Galaxies*, [astro-ph/0608665](https://arxiv.org/abs/astro-ph/0608665) | Sections 4 and 9 | The feedback loop: trailing waves go in, reflect at the centre as leading waves, and rebound at corotation as amplified trailing waves. x1 orbits are elongated along the bar. More random motion suppresses the bar instability. |
| NED Level 5, *Galactic Rings*, [11.1 Bar Formation](https://ned.ipac.caltech.edu/level5/Rings/Rings11_1.html) | Section 11.1 | Amplification comes from differential rotation, epicyclic motion and self-gravity working together while the wave swings from leading to trailing. |
| Wikipedia, [Toomre's stability criterion](https://en.wikipedia.org/wiki/Toomre%27s_stability_criterion) | Definition | Q = σ_R κ / (3.36 G Σ), with κ the epicyclic frequency. |
| Worrakitpoonpon 2025, [ApJ 979, 166](https://iopscience.iop.org/article/10.3847/1538-4357/ada35f) | Abstract | Q alone does not decide it. Full stability needs both high Q and a high central mass concentration, and some hot disks form bars faster than colder ones. |
| Zheng and others 2025, [ApJ 986, 90](https://iopscience.iop.org/article/10.3847/1538-4357/adcf93) | Abstract | A flyby can bring a bar's start forward or delay it, and can force a bar in a hot disk that resists one alone. |
| Łokas 2018, [arXiv 1803.09465](https://arxiv.org/abs/1803.09465) | Abstract | Strong flyby bars formed only when the companion passed in the same direction as the disk's spin. Our flyby is set up that way. |
| Saha & Elmegreen 2018, [arXiv 1803.10445](https://arxiv.org/abs/1803.10445) | Abstract | Dense bulges can prevent bars for at least 4 billion years even at low Q, partly through an ILR. |
| Sellwood 2016, [arXiv 1601.03406](https://arxiv.org/abs/1601.03406) | Abstract, introduction | A heavy halo that cannot respond quells the bar. A live halo makes bars grow substantially faster. |
| Athanassoula 2003, [astro-ph/0302519](https://arxiv.org/abs/astro-ph/0302519) | Abstract | Bars grow stronger by giving angular momentum to the outer disk and the halo. |
| Fujii and others 2018, [arXiv 1712.00058](https://arxiv.org/abs/1712.00058) | Abstract | Bar formation time rises exponentially as the disk's share of the mass falls. |
| Athanassoula and others 2013, [arXiv 1211.6754](https://arxiv.org/abs/1211.6754) | Abstract | In gas-rich disks, bars formed later and ended up weaker. |
| Bland-Hawthorn and others 2024, [arXiv 2402.06060](https://arxiv.org/abs/2402.06060) | Abstract | In heavy disks, turbulent gas sped bar formation up. |
| Rosas-Guevara and others 2025, [arXiv 2411.16876](https://arxiv.org/abs/2411.16876) | Abstract, introduction | Supernova energy delays bars, and the strongest feedback prevents them. At least two-thirds of local spirals have a bar, including the Milky Way. |
| López and others 2024, MNRAS 529, 979, read as [arXiv 2403.13061](https://arxiv.org/abs/2403.13061) | Abstract | In TNG50, barred galaxies have more stars relative to dark matter in the centre from early on. No clear link between mergers and bars. |

The journal page of MNRAS 529, 979 and the unimib.it PDF of Rosas-Guevara 2025 could not be opened, so the arXiv versions were read.
Toomre (1964, 1981) were not read directly. Their results are taken from the reviews above.

## What is simulated and what is drawn

| Scene | Type |
|---|---|
| Opening, 3 (cold and hot), 7 (star orbits), 8 (flyby, dense centre, halo), ending | N-body simulation, 300,000 stars per run |
| 5 (ripple swings) | N-body simulation, 360,000 stars. Only the two-armed part of the density is shown, with contrast boosted |
| 1 (tug of war), 4 (Q balance), 6 (feedback loop) | Schematic |
| 2 (cold and hot orbits) | Schematic, drawn with the standard epicycle formula |
| 9 (gas) | Text from published papers, nothing simulated |

**Measured results.** Bar strength is A2/A0 inside two disk scale lengths (6 kpc).

| Run | Q at start | Result over 2.2 billion years |
|---|---|---|
| Cold disk | 1.1 | Passes 0.2 at about 0.4 billion years, about 0.30 late on |
| Hot disk | 2.0 to 2.3 | Never above 0.10. A small weak oval grows in the centre |
| Cold + dense centre (30% of disk mass) | 1.1 | Passes 0.2 at about 1.1 billion years, about 0.31 late on. Delayed, not stopped |
| Cold + heavy halo | 1.1 | About 0.00, no bar |
| Hot + flyby (companion as heavy as the disk) | 2.0 to 2.3 | About 0.24 late on |
| Seeded leading ripple | 1.2 | Turns from leading to trailing and grows about 9 times in 220 million years |
| Same, without the ripple | 1.2 | Stays below the seeded run's starting strength |

A repeat of the cold and hot runs with different random stars (60,000 each, 3.1 billion years) agreed: cold about 0.25 late on, hot 0.13 at most.

**Simplifications.** The disk is flat (2D), with gravity softened to imitate thickness. The halo and dense centre are fixed and cannot respond, so the live-halo effect is quoted from papers, not shown. There is no gas or star formation. Times assume a 3 kpc scale length and 5e10 solar masses. The ten orbits in scene 7 were picked as clear examples; about 63% of the tracked inner stars were lined up with the bar. Scene 6 follows the textbook loop, which was not separately measured in our runs.
