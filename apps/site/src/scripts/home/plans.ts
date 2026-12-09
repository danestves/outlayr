export function startPlans(receipt: HTMLElement) {
    const buttons = [...receipt.querySelectorAll<HTMLElement>("[data-pick-cadence]")];
    const parts = [...receipt.querySelectorAll<HTMLElement>("[data-cadence]")];
    for (const button of buttons) {
        button.addEventListener("click", () => {
            for (const other of buttons) {
                other.ariaPressed = String(other === button);
            }
            for (const part of parts) {
                part.hidden = part.dataset.cadence !== button.dataset.pickCadence;
            }
        });
    }
}
