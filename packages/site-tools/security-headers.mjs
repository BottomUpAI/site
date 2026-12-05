// Prints each production security header as "name<TAB>value", for
// verify-deploy.sh to compare with what a site actually sends.
import { SECURITY_HEADERS } from "./serve.mjs";

for (const [name, value] of Object.entries(SECURITY_HEADERS)) console.log(`${name}\t${value}`);
