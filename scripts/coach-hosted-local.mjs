import {applicationCommand} from "./coach-application.mjs";
import {dailyHostedEnvironment} from "./hosted-environment.mjs";
const args=process.argv.slice(2);
async function run(){
 if(args.length<1||args.length>2||args.length===2&&args[1]!=="--daily")throw new Error("Invalid Hosted command");
 const env=args[1]==="--daily"?await dailyHostedEnvironment():process.env;
 await applicationCommand(args[0],env,"hosted");
}
run().catch(()=>{console.error("Hosted startup/control failed closed. Check the daily configuration, encrypted custody and target authorization; no automatic repair or enablement.");process.exitCode=1;});
