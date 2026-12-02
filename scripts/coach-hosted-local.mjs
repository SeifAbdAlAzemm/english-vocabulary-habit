import {applicationCommand} from "./coach-application.mjs";
applicationCommand(process.argv[2],process.env,"hosted").catch(()=>{console.error("Hosted-backed local command failed closed. Check private operator configuration; no automatic repair or enablement.");process.exitCode=1;});
