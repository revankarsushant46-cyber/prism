# Prism | Acceptance tests and demo

Use new tasks in a sandbox. Keep CLSD-6 and its history intact. Reserve one task for the U1 walkthrough and a second for the dual-battery stress test. Each issue holds one active board. Local tabs on the same origin share one saved board. Use a fresh browser profile for independent local tests.

## Before recording

| Owner | Test | Observable pass condition |
| --- | --- | --- |
| Developer | Clean checkout with supported Node and npm ci. Run npm test, npm run build and npm run check -- examples/ci. | All tests pass. CI sample has 1,444.444 mA peak, 56 g mass, 51.4 °C junction. |
| Developer | Serve dist locally. Run test/browser.py in Chromium and Playwright Firefox. | Navigation, mobile width, theme, offline copy, simulation, approval, import and export pass without page exceptions. |
| Teammate | Import a previously unseen CSV. Map headers and attach placement. Try duplicate references, an invalid parent and missing thermal inputs. | Valid rows match the source. Invalid rows leave the last saved revision intact. Missing required data prevents release. |
| Teammate | Start Custom circuit. Add a converter on VR1. Drag VR1 onto its child. Reconnect a load to BT1. Cancel. | Cycle rejected, load changes rail, cancel keeps the saved revision. Enter the rail name manually on touch screens. |
| Both | Choose Dual battery B on the second task. Inspect BT1 at 6 V. Compare candidate C. | B draws about 3,648.80 mA against 3,000 mA, weighs 236.3 g. C has about 551.2 mA current margin and 1.7 g mass margin. BT2 contributes mass only. |
| Both | Download the PDF from Engineering evidence before and after approvals. | Issue, revision, gate, units, reviewers and approval match the panel. A simulation never appears as a saved design. |

## After the owner deploys

1. Run authenticated Forge lint before deploying. Check that the installed app version exposes the two optional Rovo inputs. Verify any prompts for an installation upgrade. Keep the existing app ID.
2. In a company-managed project, attach Prism release approval to each path into Done for the hardware Task workflow. Avoid affecting unrelated work types. Publish. Verify Done fails on a blank task before saving the board.
3. With two accounts, confirm both see the same revision. Check a viewer cannot save. Check an inaccessible issue reveals no review through Rovo. If a panel hangs, capture the issue key, time, browser, any retry message and redacted console output. A missing log alone cannot identify the cause.
4. Follow the demo. Verify the failed transition, successful transition and second-account refresh. A Jira subtask closure must never count as a Prism sign-off. Test a stale write in two tabs. A saved engineering change after approval must invalidate release.
5. Save evidence for each run with commit, site, browser, task key, expected result, observed result and screenshot. Record blocked tests as pending. Check current competition rules, video limit and installation instructions before submission.

## Two-person demo · suggested 150-second cut

| Time | Presenter | Action and narration |
| --- | --- | --- |
| 0–15 s | Satvik | Show the demo board on a fresh Jira Task. Save it. “Rev A supplied 1,000 mA. Rev B supplies 700 mA. The loads still draw 800 mA.” |
| 15–35 s | Satvik | Attempt Done. Hold on the 800 / 700 mA validator message. Cancel. “This change cannot slip through the release workflow.” |
| 35–55 s | Teammate | Ask Rovo “What changed on PCB-1 and why is release blocked? Simulate U3 at +20%.” Substitute the real key. Expect 870 mA simulated versus 800 mA saved. |
| 55–80 s | Teammate | Open Power → Compare fixes. “A 12.5% reduction brings us to the limit. The 900 mA regulator gives 100 mA headroom.” Show mass and temperature. |
| 80–105 s | Satvik | Apply the 900 mA swap. Show 72 g and 73 °C. Attempt Done again, then cancel the pending-review message. Create review tasks for the corrected revision. |
| 105–135 s | Both | Verify the demo assumptions. Record the actual electrical, thermal and mechanical checks in Prism. Approve the corrected revision. Move Jira to Done. |
| 135–150 s | Teammate | Download the PDF. Show the revision and signatures. “The decision stays connected to the board that was reviewed.” |

Optional follow-up on the second task: drag a load between supplies in the editor and show the draft upstream current changing. Cancel to preserve the saved board. If Rovo is unavailable, use the local comparison and identify it as a simulation. If Jira is unavailable, label the standalone demonstration clearly and omit claims of a live transition.
