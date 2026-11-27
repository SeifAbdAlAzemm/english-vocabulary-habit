# Milestone 7A cumulative change manifest

Snapshot: 21 November 2026 (Africa/Cairo). Comparison: current working tree versus HEAD, including accepted uncommitted M1–M6 work and the focused capitalization fix. Git status is not a new commit.

**18 modified tracked files; 69 untracked files; 87 cumulative changed paths.** M7A delta versus its 132-file preflight: 11 new/modified paths (see last column). Ignored generated build/log/temp/config files and environment secrets are excluded. No dependency or migration change is introduced by 7A.

SHA-256 identifies the current on-disk bytes (including line endings), not an approval or deployed checksum. The manifest excludes its own hash to avoid self-reference. Regenerate/review hashes if any source changes before release.

| Git state | Path | SHA-256 | 7A delta |
| --- | --- | --- | --- |
| M | [docs/Codex_Vertical_Slice_03_Kickoff.md](../docs/Codex_Vertical_Slice_03_Kickoff.md) | `04410c336efedf1da262012887f3515b7cfbca5b5bd38089d4e0a81a7a27490b` | no |
| untracked | [docs/Vertical_Slice_03_Day0_Mock_Case_Fix_Report.md](../docs/Vertical_Slice_03_Day0_Mock_Case_Fix_Report.md) | `753f492de2e002d180d2b462808a7d5bdcb2cea41fbb63d064ce7e05123f9b7c` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_02_Hardening_Report.md](../docs/Vertical_Slice_03_Milestone_02_Hardening_Report.md) | `288ac491ae8567f9d27b5c57382e8b0812a3b83a680797b4e14e3e106f8f0405` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_02_Implementation_Report.md](../docs/Vertical_Slice_03_Milestone_02_Implementation_Report.md) | `a53ed431ffd7e85b697d6eed57a4129fdd9358eb3c39bcc204ffff1fada3d875` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_03_Implementation_Report.md](../docs/Vertical_Slice_03_Milestone_03_Implementation_Report.md) | `b424149f204fa9a1625acfc939b402e1eb425d9ea6bf4b76aece31b1f6928345` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_04_Implementation_Report.md](../docs/Vertical_Slice_03_Milestone_04_Implementation_Report.md) | `094cb827dc78423b52dcfd29b89238d6d76ca81c383ff7320134687c75e7acf7` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_05_Implementation_Report.md](../docs/Vertical_Slice_03_Milestone_05_Implementation_Report.md) | `ad5f4b132eb7a19d8aa07b279bd7a0001e4f23a60837c60519b2b498b9b59f60` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_06_Implementation_Report.md](../docs/Vertical_Slice_03_Milestone_06_Implementation_Report.md) | `1e90beaaf42b81df9c2a7d373b8c2f741dc73082a343ab74a99d6c49f434cbe4` | no |
| untracked | [docs/Vertical_Slice_03_Milestone_07A_Audit_Report.md](../docs/Vertical_Slice_03_Milestone_07A_Audit_Report.md) | `aa0869582ab671daf6d380948bf7826805b24852a5ae6ba8108a23760a1218bf` | yes |
| untracked | [docs/Vertical_Slice_03_Milestone_07A_Change_Manifest.md](../docs/Vertical_Slice_03_Milestone_07A_Change_Manifest.md) | `self_not_hashed` | yes |
| untracked | [docs/Vertical_Slice_03_Milestone_07A_Owner_Checklist.md](../docs/Vertical_Slice_03_Milestone_07A_Owner_Checklist.md) | `538511f64254c41361e75abebcd74ba54b20d126554fa0f055addcc385e03b3f` | yes |
| untracked | [docs/Vertical_Slice_03_Product_Architecture_Decisions.md](../docs/Vertical_Slice_03_Product_Architecture_Decisions.md) | `0446d400336d06b11a3b68eacef065a05e341929bccad9a53760fd251ed50da3` | no |
| untracked | [docs/Vertical_Slice_03_Real_Model_Quality_Gates.md](../docs/Vertical_Slice_03_Real_Model_Quality_Gates.md) | `b35096c7a3037f25fab41d6359c6582bbdb5fafe5b5469cc65ac703c4a0ce6b3` | yes |
| untracked | [docs/Vertical_Slice_03_Release_Plan.md](../docs/Vertical_Slice_03_Release_Plan.md) | `b8fa4c35ccaccad85c7e7b2daec9c774b38e9d96c39162e9e03fa49a9b7241d1` | yes |
| untracked | [evals/dataset/candidates.v1.ts](../evals/dataset/candidates.v1.ts) | `a1a2d7c00dd83806cf612a45b5a7c1cbe0e08e6b29f245c82a276240b2ffbcb9` | no |
| untracked | [evals/GRADING_GUIDE.md](../evals/GRADING_GUIDE.md) | `fc223d30244cffdb34dece45f5453d020cc838be7b688b245b21d753fb2bf04c` | no |
| untracked | [evals/harness.ts](../evals/harness.ts) | `50a8e53514ff751c7b2b0e1ba02157d9f00a0804aa23ec2f7d2b94b0230c53f7` | no |
| untracked | [evals/README.md](../evals/README.md) | `14024d46880bc45f39cf38d1fb58e2d6cce25301c3911395df566eccd5bc3c07` | no |
| untracked | [evals/reports/offline-contract.v1.json](../evals/reports/offline-contract.v1.json) | `f14b480ac1634e845de1430c388531e687ad7af5e4e959d2324f2c2e90000a69` | no |
| untracked | [evals/review/candidates.v1.json](../evals/review/candidates.v1.json) | `141cf8bf9265c0827aa9f91cc2ae236b4c62b008390225d17cc0579a72bb03a1` | yes |
| untracked | [evals/review/README.md](../evals/review/README.md) | `11253d19f3c8e3047d23f18c2fb370cae5a6e49f32a04dd852a632eb9761a761` | yes |
| untracked | [evals/review/REVIEW_WORKSHEET.md](../evals/review/REVIEW_WORKSHEET.md) | `2a0851052e7d42c9ff1989f0262692392b55751680bd87d655ccff3a9af9da9b` | yes |
| untracked | [evals/run.ts](../evals/run.ts) | `fde58a5254e0c3e99ac47c333f6800add8b5dc6a9cbd0b0b1ad8fdbfe2925f4b` | no |
| M | [package.json](../package.json) | `2aa416678c01fa05a631a917f07b41ee1761fbdda9689d391590d1f4a67211da` | no |
| untracked | [scripts/audit-e2e-local.mjs](../scripts/audit-e2e-local.mjs) | `34ad4bf4ed9ddf0e5533a996f18b15093017368899c080708abd7f731586b7bb` | yes |
| untracked | [scripts/coach-local.mjs](../scripts/coach-local.mjs) | `0b2bab46b1a95750ff322cb0ce8ef4f68ce2af1b0b3d1ce96a15e3c313c15660` | no |
| M | [src/app/actions.ts](../src/app/actions.ts) | `969ef2c44f6d3aeb7116897948a829e119daf0c1aa2878180d469a7bb4764870` | no |
| M | [src/app/page.tsx](../src/app/page.tsx) | `8add0cb5ef72b1310d3c63f260047fe2acaedaedd8b144617d2f02f3b9137f4b` | no |
| M | [src/app/review-actions.ts](../src/app/review-actions.ts) | `974fb027452ab2d741a64510905cc95414b01f6016800659312d424fc5c0bfb8` | no |
| M | [src/app/session/page.tsx](../src/app/session/page.tsx) | `749b8fb30fdf6bd946cdfc8fbd7f3ec1f9950e0a7958b00a5947e81e345eb1cd` | no |
| M | [src/app/words/page.tsx](../src/app/words/page.tsx) | `caf30e2827f40516207a93b7fb8ff8ffef90818dab0b63372da365e87bc81a48` | no |
| M | [src/components/review-panel.tsx](../src/components/review-panel.tsx) | `e82c9efd09e696120b94f8e0a0e37e1db57af40871ffe79bf9c7e14192bd2c63` | no |
| M | [src/components/session-editor.tsx](../src/components/session-editor.tsx) | `0f072cf344821b203b068cd41bb31ca080db283cbbbb9b575ab3dce23c12f1f4` | no |
| M | [src/components/session-history.tsx](../src/components/session-history.tsx) | `a62f3f9064a8eb3f8123e33ac4e4f7725d1c45e3b0055dafda1e1cf8a81d6d41` | no |
| M | [src/components/word-reviews.tsx](../src/components/word-reviews.tsx) | `8a0ab85191f51077623d2306158a5b47b37696ebbeb9d5ef766e7c7e62003f78` | no |
| untracked | [src/features/coach/actions.ts](../src/features/coach/actions.ts) | `d7d1144e8dfe19ddf6bd51f6a4f0b21c43c7ce73398a9537dcbb3ec704d30c4a` | no |
| untracked | [src/features/coach/contracts.ts](../src/features/coach/contracts.ts) | `b7979fcc12903883c4fc165cf88c5ac7bf5fc057433a6e1003a340f4f505716e` | no |
| untracked | [src/features/coach/day7-panel.tsx](../src/features/coach/day7-panel.tsx) | `f30a51921d97b2e10dccfa1ec79dbfbfe41a7b112e3a251628535bda132f2376` | no |
| untracked | [src/features/coach/engine/config.ts](../src/features/coach/engine/config.ts) | `2b666f44b89a9d5ac18e3a0bf7e1701724ff6c1e0d39722cffbe7b9465a406a5` | no |
| untracked | [src/features/coach/engine/contracts.ts](../src/features/coach/engine/contracts.ts) | `c9974ef1d970fe2f2e84f0e465e9ce00d1cc8c2ca69df0f50ee0e3d6d127b17b` | no |
| untracked | [src/features/coach/engine/fake.ts](../src/features/coach/engine/fake.ts) | `ed2fb318dfa066450144b1daba97dfbe2894eb1800141fde03c38454f1060462` | no |
| untracked | [src/features/coach/engine/index.ts](../src/features/coach/engine/index.ts) | `6e00076f77eb404671b071f55b50912d25b714bce44e67a5ae561fe375066180` | no |
| untracked | [src/features/coach/engine/llm.ts](../src/features/coach/engine/llm.ts) | `05ff77da45bf74db3f29511f6eae7b5dfcf185e5b03ca3c0c68b2a4eb4adb057` | no |
| untracked | [src/features/coach/engine/prompts/correct.v1.ts](../src/features/coach/engine/prompts/correct.v1.ts) | `3eb911115c094627f08cfd2c1b9c68a481ba515e9f5cd191ca1a94483cf22024` | no |
| untracked | [src/features/coach/engine/prompts/evaluate.v1.ts](../src/features/coach/engine/prompts/evaluate.v1.ts) | `79b2f0e2993c5f9ee7832c1b10ddd118dcc8eeb1aa448cbff9e6ad771af40fd2` | no |
| untracked | [src/features/coach/engine/prompts/rubric.v1.ts](../src/features/coach/engine/prompts/rubric.v1.ts) | `a4ec12a9325e749b2c63caa173b675150c8e11492bc71d3d7938e68c1389ab78` | no |
| untracked | [src/features/coach/engine/validate.ts](../src/features/coach/engine/validate.ts) | `41f9e37819c024cbdd84cd7838c3e075f67f3ab11bf88063ca7d7072dbac96da` | no |
| untracked | [src/features/coach/mock-fixtures.ts](../src/features/coach/mock-fixtures.ts) | `c0a9fbefb8be1e3046b2ac86d918d7ce56c144d36ee6bd025569e901e3b0d93c` | no |
| untracked | [src/features/coach/offline-config.ts](../src/features/coach/offline-config.ts) | `fad6f88f0ae54fd36661c789ea675d2f923da2876ceb62aecf17d6ca1ebdb85c` | no |
| untracked | [src/features/coach/panel.tsx](../src/features/coach/panel.tsx) | `9ffe7d39e735acf9bd97f933ab0381a05b1b4892a2a53668678b6423f45bcbef` | no |
| untracked | [src/features/coach/repository.ts](../src/features/coach/repository.ts) | `940ecf96796fcc588923c6e321b1211037dbf5e873322815969d0255fd13b2d8` | no |
| untracked | [src/features/coach/service.ts](../src/features/coach/service.ts) | `d3f8ae1d16139d46b843aa59883b3d46b0ab1c4b71ad0bb01b311dd926ec419d` | no |
| untracked | [src/features/learning/actions.ts](../src/features/learning/actions.ts) | `0610e890bda8ba69cd2cc346e58d869f2426311d707ddc8223a232f586ca67cf` | no |
| untracked | [src/features/learning/contracts.ts](../src/features/learning/contracts.ts) | `9c407910e906b37c053c8cd5249eae9fe635f18a3910ff8a7dc030b08eb3f78a` | no |
| untracked | [src/features/learning/repository.ts](../src/features/learning/repository.ts) | `d2ea51df9542fee6e0574d3c6b5f8ea2cbcfa10915ea0642d3f7f347a6dbf18f` | no |
| untracked | [src/features/learning/summary.tsx](../src/features/learning/summary.tsx) | `83482571c7de61d531c452ab6adb46aca27e46b288d31fe4184d0d38d1be1086` | no |
| untracked | [src/features/learning/wizard.tsx](../src/features/learning/wizard.tsx) | `2ab9289d0718e8b7bf3ef850dc9ec28046aeb81df9f298406dd1a1bbfc791738` | no |
| untracked | [src/features/learning/workflow.ts](../src/features/learning/workflow.ts) | `21a814d98bc371902e98444f6f2d6f07a961084e13b8e1441bd40930a76f2966` | no |
| M | [src/lib/model.ts](../src/lib/model.ts) | `3989ffb844806abd43be2d0eb2b1a7d6b86bd5cffa3c739c563ae7221be893ac` | no |
| untracked | [src/lib/production-comparison.ts](../src/lib/production-comparison.ts) | `7b8d2551309af5ba50fa989f90020025ab1e6dc15d9854a9f7c1baf40d3a4d1f` | no |
| M | [src/lib/reviews.ts](../src/lib/reviews.ts) | `a005b3fdb71eba50979caf5ce388a6c8f7ae813d26f837aa42f6c07d6545d2bd` | no |
| untracked | [supabase/migrations/20261120000100_vertical_slice_03_persistence.sql](../supabase/migrations/20261120000100_vertical_slice_03_persistence.sql) | `9f6b5534632159ae7ac10a350d361fea83f101d18e0fffe0500bfa480ce0e5de` | no |
| untracked | [supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql](../supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql) | `341c13db202a478f6cae8a7714fb81ffd5b61230f144fcbdce03c18374573487` | no |
| untracked | [tests/coach.test.mjs](../tests/coach.test.mjs) | `96701335b5e09e1cbe3ed9a91c03cdf938301f49eccfc22ee3d03d918553aef0` | no |
| M | [tests/concurrency/postgres.test.mjs](../tests/concurrency/postgres.test.mjs) | `9efec511262cf39b0ea51130b8221e809052c9841aee7d918ef4d56428ce2b64` | no |
| untracked | [tests/day0-security.test.mjs](../tests/day0-security.test.mjs) | `86feda831ad078ce2ca58a84b4e14d6280727e401d9c1d56d2a0b6d8f0d2e6c7` | no |
| untracked | [tests/day0-service.test.mjs](../tests/day0-service.test.mjs) | `cceb3e7cb3c4c4c4316b277681280da5fd298006134198d85011658db22983d8` | no |
| untracked | [tests/day7.test.mjs](../tests/day7.test.mjs) | `85a2eb0b6fe64ab31c39a7764a09bb83c2df87c8c7807067d7b1d41e0d8379d2` | no |
| M | [tests/e2e/slice.spec.ts](../tests/e2e/slice.spec.ts) | `c168953da89fea78cca12b0434357492cb1392e986c303a09726e78f7ab5aa48` | yes |
| untracked | [tests/engine-boundary.test.mjs](../tests/engine-boundary.test.mjs) | `5428efb603790165b8b662ab0c0c8b24b0b32d766cb5eee4d9339da9c6338d72` | no |
| untracked | [tests/engine-evals.test.mjs](../tests/engine-evals.test.mjs) | `c8e841621bf19b718550747dde6b24e7b80b234f053aeb29f78b4497e1f5430f` | no |
| untracked | [tests/engine.test.mjs](../tests/engine.test.mjs) | `32e0b9e52defb51afb541588db26a829814e7ebe3f170419c08f4d6fd0026894` | no |
| untracked | [tests/fixtures/coach-local.sql](../tests/fixtures/coach-local.sql) | `399b29242bf5a8b60cd39f8d1406f96496ba5a5555f1d96b561320d682567d40` | no |
| untracked | [tests/fixtures/production-comparison.json](../tests/fixtures/production-comparison.json) | `fc81831119eafb74622ccd8f5889573a9db7e3dc370d1f0d1080e4848ada3a31` | no |
| untracked | [tests/helpers/coach.mjs](../tests/helpers/coach.mjs) | `76eed1fa864bd622cde34c8900b05510865f08265379493c46cacf045fc8cb7b` | no |
| M | [tests/helpers/database.mjs](../tests/helpers/database.mjs) | `e4b7990160a72426c4dd9a0a91d3d1de10187d94433a24fd5e3ef2a5ec111754` | no |
| untracked | [tests/helpers/day7-fixtures.mjs](../tests/helpers/day7-fixtures.mjs) | `0a2ee442844f3d2746223892411c37a5eca467da8040e48773e979f17947036d` | no |
| untracked | [tests/helpers/disposable-coach-stack.mjs](../tests/helpers/disposable-coach-stack.mjs) | `9cd46fbc561bf42c25b1208b878f0711a1f14fbb6a829d6982106cb824cf4654` | no |
| untracked | [tests/helpers/learning-fixtures.mjs](../tests/helpers/learning-fixtures.mjs) | `1cef0fca20e4b986b29b51df0bcc2de39fe93205b2bd175ab891da2e5b6c35b8` | no |
| untracked | [tests/learning.test.mjs](../tests/learning.test.mjs) | `fb5a492a598f6026e0751560fe2c02abfe80d9bcfaee00de32aae54f3ac7cc59` | no |
| untracked | [tests/local/coach.test.mjs](../tests/local/coach.test.mjs) | `42d8be55dfb09733d2869e7cef4c5a9e192169d3cb538b4bb7422bcbd8ea8bc3` | no |
| untracked | [tests/mock-fixtures.test.mjs](../tests/mock-fixtures.test.mjs) | `8941063014d1bf0952a4719f1f38509752cf675979e94c6c9b3e4a74b177d8ee` | no |
| untracked | [tests/runtime/coach.test.mjs](../tests/runtime/coach.test.mjs) | `5ff1edadad0cc6b1a9a6a6469ae1dcdfb9cfc888f562189ba0bf5e01da7ea031` | yes |
| M | [tests/runtime/dashboard.test.mjs](../tests/runtime/dashboard.test.mjs) | `a7f5bc135c83d0e1ec63b683c890363eab35df7a3cddf0ce45107cc607d07307` | no |
| untracked | [tests/runtime/day7.test.mjs](../tests/runtime/day7.test.mjs) | `825d1d5b8e17c561d22a563cc818864a1f5a280ac775b813541e4a65681a52e3` | no |
| untracked | [tests/runtime/learning.test.mjs](../tests/runtime/learning.test.mjs) | `af16b4734a899d3fb5c3e73a0228f3ac59457108fddbfd13ee424369579cc8f6` | no |
| M | [tsconfig.json](../tsconfig.json) | `a0658285f00d84060770f4cc4ff58ed5741ba277788963226225228ba9684a63` | no |

## Ordered migration bytes

| Migration | SHA-256 | Deployment baseline |
| --- | --- | --- |
| [20261114000100_vertical_slice_01.sql](../supabase/migrations/20261114000100_vertical_slice_01.sql) | `c041cd06b681a1ce2c3e9703b911943ccc1e38120d34c98ff997a480cfca30d1` | Previously deployed; unchanged |
| [20261114000200_vertical_slice_02.sql](../supabase/migrations/20261114000200_vertical_slice_02.sql) | `05b43a583a8b48318576fc6dcc51235909697bd35e1bf84575cfdd3748ddcfb3` | Previously deployed; unchanged |
| [20261120000100_vertical_slice_03_persistence.sql](../supabase/migrations/20261120000100_vertical_slice_03_persistence.sql) | `9f6b5534632159ae7ac10a350d361fea83f101d18e0fffe0500bfa480ce0e5de` | Accepted additive Slice 03; no hosted rollout in this audit |
| [20261120000200_vertical_slice_03_day0_security.sql](../supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql) | `341c13db202a478f6cae8a7714fb81ffd5b61230f144fcbdce03c18374573487` | Accepted additive Slice 03; no hosted rollout in this audit |

The release plan's exact source/migration approval refers to a reviewed immutable release snapshot, not these uncommitted files alone. No commit, push, deployment or hosted access was performed.
