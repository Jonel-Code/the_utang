import "dotenv/config";
import { ensureSeeded } from "../src/server/seed.ts";
import { ledgerService } from "../src/server/services/ledger.service.ts";

async function main() {
	await ensureSeeded();
	const overview = await ledgerService.getOverview();
	console.log(
		`Seeded Peer Borrow DB — active user: ${overview.activeUser.name} (@${overview.activeUser.handle})`,
	);
	console.log(
		`Users: ${overview.users.length} | Pending requests: ${overview.pendingRequests.length} | History entries: ${overview.history.length}`,
	);
	console.log(
		`Totals: Lent $${overview.totalCredits.toFixed(2)} | Borrowed $${overview.totalBorrowed.toFixed(2)} | Net $${overview.netBalance.toFixed(2)}`,
	);
}

main().catch((err) => {
	console.error("Seed failed:", err);
	process.exit(1);
});
