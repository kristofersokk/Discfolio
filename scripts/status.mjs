// Usage:
//   npm run status -- 12/03 resolved   set a ticket's status everywhere
//   npm run status -- 14 claimed       set an epic's status everywhere
//   npm run status -- --check          fail when the same status differs
import { findMismatches, setStatus, validStatuses } from './epic-status.mjs';

const root = 'docs/epics';
const args = process.argv.slice(2);

if (args[0] === '--check') {
    const problems = findMismatches(root);
    for (const problem of problems) console.error(problem);
    if (problems.length === 0) console.log('Statuses are consistent.');
    process.exit(problems.length === 0 ? 0 : 1);
}
if (args.length !== 2) {
    console.error(
        'Usage: npm run status -- NN/MM <status> | NN <status> | --check',
    );
    console.error(`Statuses: ${validStatuses.join(', ')}`);
    process.exit(2);
}
try {
    for (const path of setStatus(root, args[0], args[1], console.warn))
        console.log(`updated ${path.replaceAll('\\', '/')}`);
} catch (error) {
    console.error(error.message);
    process.exit(2);
}
