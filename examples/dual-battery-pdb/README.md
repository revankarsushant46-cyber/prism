# Dual battery power distribution example

This is an illustrative design exercise. All values, including ratings, footprints and coordinates, are assumptions. Part strings are labels and do not constitute validated procurement or datasheet information. The pack IDs denote fictional protected assemblies. The assumed 104 g and 110 g per pack include two cells and packaging. Confirm actual masses, protection, wiring, switch and thermal limits before using a real design.

Only BT1 supplies the active bus. BT2 counts toward mass as a standby pack. The model does not simulate transfer, redundancy, parallel current sharing or transient response. A 250 g assembly budget, 25 °C ambient and 125 °C junction limit are specific to this example. The regular 100 g limit would reject all three assemblies.

In a new issue, choose Dual battery and select B or C. Each choice loads its own limits, placement and A baseline. Manual CSV imports require the same limits via Edit rails & limits. The baseline is a reference, not evidence of approval.

| Candidate | BT1 demand at 6 V | BT1 limit | Mass including standby | Peak current check |
|---|---:|---:|---:|---|
| A | 2750.48 mA | 3000 mA | 235.3 g | Pass |
| B | 3648.80 mA | 3000 mA | 236.3 g | Fail |
| C | 3648.80 mA | 4200 mA | 248.3 g | Pass |

B raises both actuator peaks. C assumes a higher capacity supply path for the same demand and leaves 1.7 g mass margin. A passing calculation still requires review and approval.
