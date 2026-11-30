import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import type { PaperStyle } from "./PaperShaderCanvas";
import { ReceiptPaper } from "./ReceiptPaper";

export interface AuthPaperShellProps {
	backTo?: "/" | "/app" | "/try";
	backLabel?: string;
	paperStyle?: PaperStyle;
	tornBottom?: boolean;
	ariaLabel: string;
	isBusy?: boolean;
	children: ReactNode;
}

/**
 * Shared centered desk + `ReceiptPaper` layout used by `/login`, `/signup`,
 * and `/invite/$token` so onboarding routes maintain consistent chrome.
 */
export function AuthPaperShell({
	backTo = "/",
	backLabel = "Peer Borrow",
	paperStyle = "receipt",
	tornBottom = true,
	ariaLabel,
	isBusy = false,
	children,
}: AuthPaperShellProps) {
	return (
		<div className="min-h-screen bg-[var(--desk-bg)] text-[var(--paper-ink)]">
			<main className="page-stage mx-auto flex max-w-md flex-col gap-5 px-4 py-12 sm:py-16">
				<Link
					to={backTo}
					className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-[var(--paper-muted)] transition hover:text-[var(--paper-ink)]"
				>
					<ArrowLeft className="h-3.5 w-3.5" />
					{backLabel}
				</Link>

				<ReceiptPaper
					paperStyle={paperStyle}
					tornBottom={tornBottom}
					animateEntry={false}
					ariaLabel={ariaLabel}
					ariaBusy={isBusy}
					bodyClassName="relative overflow-hidden px-7 py-8"
				>
					{isBusy ? (
						<div
							aria-hidden="true"
							className="ink-loader-bar absolute inset-x-0 top-0 h-1"
						/>
					) : null}

					{children}
				</ReceiptPaper>
			</main>
		</div>
	);
}
