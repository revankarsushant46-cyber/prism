# Forge verification before submission

Official rules at https://codegeist2026.devpost.com/rules

The project includes a Jira issue panel and a read-only Rovo agent. The standalone page is for local demonstrations. The registered team ID is already present. Keep the development and production installations separate.

- Confirm eligibility, authorship, rights to assets and permission to use third-party services. Review dependencies and notices before distribution.
- Run npm ci, npm test and npm run build. Run forge lint in your authenticated environment.
- Install in a test Jira project with a creatable subtask type. Have an admin attach **Prism release approval** to a test transition and publish the workflow. Verify that a fresh issue cannot transition before saving a board.
- Choose **Save demo board**, reload and check persistence. Show a failed limit, explain the calculation and compare revisions. Preview review tasks and create a selected subtask only in the test project. Retry to check for duplicates.
- Save a passing design, complete the Prism reviews, approve and verify the transition succeeds. Check that changing the design requires approval again. Test concurrent edits and restricted access with a second account.
- Enable Rovo and use **Ask Rovo** to check saved values against the panel. Test denied access too. Verify the skill and MCP tool separately if enabled by the site admin. Only demonstrate integrations verified on the installed app.
- Deploy and enable sharing in the Atlassian developer console only when ready. Verify the actual installation link on a separate site. Document all installation steps, required permissions and Rovo configuration.
- Provide the installation link, product description, Forge integration explanation, category and relevant bonus details, and a public YouTube demo showing the installed app in action. Keep it under five minutes.
- Official closing time is December 22, 2026 at noon Pacific, December 23 at 1:30 a.m. IST. Check Devpost for amendments.

## Release the integration branch

Use the same Forge contributor account and development environment that installed the demo. From the repository root, run the following in order. Inspect the app and account before running the deployment command.

~~~powershell
git status --short
git log -1 --oneline
forge whoami
forge install list
npm ci
npm run deploy:dev
~~~

The script stops on failed tests, packaging, engineering checks or Forge lint. It only targets development. The update adds no scopes or modules. Do not register another app. If a newer CLI requires app.rovo, use the documented metadata with a compatible schema. The local Forge 16.2.0 manifest validator rejects that field. Recheck the announced January 5, 2027 cutoff with Atlassian.

## Live test with two people

1. Create a company-managed hardware project on the existing demo site and a Task called Dual battery qualification. Scope its workflow to parent hardware tasks so unrelated tickets and subtasks can close. Attach Prism release approval to every path into Done and publish. Allow both participants to browse the project and give only the reviewers edit access.
2. In a blank issue choose Dual battery B. Save the candidate. Confirm BT1 is over by 648.80 mA at 6 V. Ask Rovo to identify the revision, assumptions and blocking condition. Verify Jira blocks Done.
3. Create review subtasks. Have the second person open a subtask, follow Open parent and verify the same revision. Check read-only access with a viewer. Never grant admin solely to read a board. If the panel never paints, collect redacted browser diagnostics before assuming a permission failure.
4. Load C, check both pack masses and verify human reviews are still needed. Record real verification notes for this simulated exercise. Export evidence before and after approval. Confirm that only the approved candidate transitions. A stale tab must reload before writing.
5. Before submission deploy the verified commit with `forge deploy -e production` from an authorized account. Enable sharing under Distribution in the developer console, select Jira, complete the required information and copy the installation link. Verify it on a second eligible site, including a fresh workflow configuration. Development records do not move to production. A demo issue URL cannot replace the installation link.
6. If the release regresses, rebuild and redeploy the previously verified revision to that environment. Preserve the registered ID and review any data compatibility changes before rollback.
