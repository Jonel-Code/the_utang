import "dotenv/config";
import { User } from "../src/models/index.ts";
import { DEMO_USER_PASSWORD, ensureSeeded } from "../src/server/seed.ts";
import { ledgerService } from "../src/server/services/ledger.service.ts";

async function main() {
	await ensureSeeded();
	const alex = await User.findByHandle("alex");
	if (!alex) {
		throw new Error("Expected seeded user @alex to exist.");
	}
	const overview = await ledgerService.getOverview(alex.id);
	console.log(
		`Seeded Peer Borrow DB — active user: ${overview.activeUser.name} (@${overview.activeUser.handle}, password: ${DEMO_USER_PASSWORD})`,
	);
	console.log(
		`Peers: ${overview.users.length} | Pending requests: ${overview.pendingRequests.length} | History entries: ${overview.history.length}`,
	);
	console.log(
		`Totals: Lent $${overview.totalCredits.toFixed(2)} | Borrowed $${overview.totalBorrowed.toFixed(2)} | Net $${overview.netBalance.toFixed(2)}`,
	);
}

main().catch((err) => {
	console.error("Seed failed:", err);
	process.exit(1);
});
