"use client";
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import Image from "next/image";
import { formatCurrency } from "@/lib/formatters";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { DialogTrigger } from "@radix-ui/react-dialog";
import { useCart } from "@/app/providers/CartProvider";
import { Prisma } from "generated/prisma";
import { PickupDetailsContent } from "./pickupTimeandDay";

/* ---------------- Types ---------------- */

export type SideGroupWithOptions = Prisma.SideGroupGetPayload<{
  include: {
    options: true;
  };
}>;

type Product = {
  id: string;
  name: string;
  priceInCents: number;
  description: string | null;
  image: string | null;
  sideGroups: SideGroupWithOptions[];
};

/* ---------------- UI Steps ---------------- */

// function PickupDetails({ onNext }: { onNext: () => void }) {
//   return (
//     <div className="flex flex-col gap-6">
//       <div className="bg-stone-200 w-full shadow-sm sm:w-1/2 flex h-11 rounded-3xl overflow-hidden">
//               <label className="cursor-pointer w-1/2 relative">
//                 <input
//                   type="radio"
//                   name="orderType"
//                   value="delivery"
//                   checked={choice === "delivery"}
//                   onChange={() => setChoice("delivery")}
//                   className="hidden peer"
//                 />

//                 <div className="h-full bg-stone-200 border  flex items-center justify-center rounded-3xl peer-checked:shadow-md peer-checked:border-gray-300 peer-checked:bg-white peer-checked:text-black transition">
//                   Delivery
//                 </div>
//               </label>

//               {/* Pickup */}
//               <label className="cursor-pointer h-full relative w-1/2">
//                 <input
//                   type="radio"
//                   name="orderType"
//                   value="pickup"
//                   checked={choice === "pickup"}
//                   onChange={() => setChoice("pickup")}
//                   className="hidden peer"
//                 />
//                 <div className=" h-full bg-stone-200 border  flex items-center justify-center rounded-3xl peer-checked:shadow-md peer-checked:border-gray-300 peer-checked:bg-white peer-checked:text-black transition">
//                   Pickup
//                 </div>
//               </label>
//             </div>

//       <p className="text-center text-sm text-muted-foreground">
//         📍 {restaurant name and address}
//       </p>
//     </div>
//   );
// }

/* ---------------- Modifier helpers ---------------- */

// A follow-up group ("Choose your drink") has showWhen = the label of an option
// in another group ("Combo: fries & drink"). It shows, counts and is required
// only while that option is picked. A showWhen that matches no option is ignored.
function groupVisibility(groups: SideGroupWithOptions[], selected: Record<string, string[]>) {
  const allLabels = new Set(groups.flatMap((g) => g.options.map((o) => o.label)));
  const picked = new Set(
    groups.flatMap((g) => g.options.filter((o) => selected[g.id]?.includes(o.id)).map((o) => o.label)),
  );
  const isChild = (g: SideGroupWithOptions) => !!g.showWhen && allLabels.has(g.showWhen);
  const visible = (g: SideGroupWithOptions) => !isChild(g) || picked.has(g.showWhen as string);
  return { isChild, visible };
}

const isReqGroup = (g: SideGroupWithOptions) => g.type === "SIDE" || g.required;
const ord = (x: { order?: number }) => x.order ?? 0;
const COLLAPSE_AT = 6; // optional groups longer than this show 4 + "See N more"

function Tick({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

/* ---------------- Add Product Card ---------------- */

function OptionRow({
  label,
  priceInCents,
  multi,
  checked,
  disabled,
  indent,
  onPick,
}: {
  label: string;
  priceInCents: number | null;
  multi: boolean;
  checked: boolean;
  disabled?: boolean;
  indent?: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role={multi ? "checkbox" : "radio"}
      aria-checked={checked}
      disabled={disabled}
      onClick={onPick}
      className={`relative flex w-full items-center gap-3 py-3.5 pr-4 text-left transition-opacity disabled:opacity-40 ${
        indent ? "pl-12" : "pl-4"
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug">{label}</span>
        {priceInCents ? (
          <span className="mt-0.5 block text-[13px] text-muted-foreground">
            +{formatCurrency(priceInCents / 100)}
          </span>
        ) : null}
      </span>
      {multi ? (
        <span
          className={`grid size-[22px] shrink-0 place-items-center rounded-[5px] border-2 transition-colors ${
            checked ? "border-foreground bg-foreground text-background" : "border-muted-foreground/40"
          }`}
        >
          <Tick className={`size-3.5 ${checked ? "opacity-100" : "opacity-0"}`} />
        </span>
      ) : (
        <span
          className={`size-[22px] shrink-0 rounded-full transition-all ${
            checked ? "border-[7px] border-foreground" : "border-2 border-muted-foreground/40"
          }`}
        />
      )}
    </button>
  );
}

function GroupHeader({
  title,
  required,
  done,
  maxSelect,
  small,
}: {
  title: string;
  required: boolean;
  done: boolean;
  maxSelect: number | null;
  small?: boolean;
}) {
  const hint =
    maxSelect === 1 ? "Select 1" : maxSelect ? `Select up to ${maxSelect}` : required ? "Select at least 1" : "Optional";
  return (
    <div className={`flex items-start justify-between gap-3 pr-4 ${small ? "pb-0.5 pl-12 pt-3" : "pb-1.5 pl-4 pt-4"}`}>
      <div>
        <h3 className={`${small ? "text-[15px]" : "text-[17px]"} font-bold leading-tight`}>{title}</h3>
        {!small && <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      {required &&
        (done ? (
          <span className="flex items-center gap-1 py-1 text-xs font-semibold text-muted-foreground">
            <Tick className="size-3.5" /> Done
          </span>
        ) : (
          <span data-req className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
            Required
          </span>
        ))}
    </div>
  );
}

const INVALID =
  "[&_[data-req]]:!bg-red-100 [&_[data-req]]:!text-red-700 dark:[&_[data-req]]:!bg-red-950 dark:[&_[data-req]]:!text-red-300";

function AddProductCard({
  product,
  selectedSides,
  setSelectedSides,
  invalidGroupIds,
}: {
  product: Product;
  selectedSides: Record<string, string[]>;
  setSelectedSides: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  invalidGroupIds: string[];
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const { isChild, visible } = groupVisibility(product.sideGroups, selectedSides);

  // Required groups first (DoorDash order), then by the owner-set display order.
  // Follow-up groups are drawn inside their parent, right under the trigger option.
  const topGroups = product.sideGroups
    .filter((g) => !isChild(g))
    .sort((a, b) => {
      const r = (isReqGroup(a) ? 0 : 1) - (isReqGroup(b) ? 0 : 1);
      return r !== 0 ? r : ord(a) - ord(b);
    });
  const childrenOf = (label: string) =>
    product.sideGroups.filter((g) => isChild(g) && g.showWhen === label).sort((a, b) => ord(a) - ord(b));

  const pick = (group: SideGroupWithOptions, optId: string) =>
    setSelectedSides((prev) => {
      const cur = prev[group.id] || [];
      if (group.maxSelect === 1) return { ...prev, [group.id]: [optId] };
      if (cur.includes(optId)) return { ...prev, [group.id]: cur.filter((x) => x !== optId) };
      if (group.maxSelect && cur.length >= group.maxSelect) return prev;
      return { ...prev, [group.id]: [...cur, optId] };
    });

  const renderOptions = (group: SideGroupWithOptions, indent: boolean) => {
    const sel = selectedSides[group.id] ?? [];
    const multi = group.maxSelect !== 1;
    const atCap = multi && !!group.maxSelect && sel.length >= group.maxSelect;
    const opts = [...group.options].sort((a, b) => ord(a) - ord(b));
    const collapsible = !isReqGroup(group) && opts.length > COLLAPSE_AT;
    const shown = collapsible && !expanded[group.id] ? opts.slice(0, 4) : opts;
    return (
      <>
        <div role={multi ? "group" : "radiogroup"} aria-label={group.title}>
          {shown.map((opt, i) => {
            const checked = sel.includes(opt.id);
            const kids = !indent ? childrenOf(opt.label) : [];
            return (
              <div key={opt.id}>
                {i > 0 && <div className={`h-px bg-border ${indent ? "ml-12" : "ml-4"}`} />}
                <OptionRow
                  label={opt.label}
                  priceInCents={opt.priceInCents}
                  multi={multi}
                  checked={checked}
                  disabled={atCap && !checked}
                  indent={indent}
                  onPick={() => pick(group, opt.id)}
                />
                {kids.length > 0 && (
                  <div
                    className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                      checked ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                    }`}
                  >
                    <div className="overflow-hidden bg-muted/50">
                      {kids.map((kid) => (
                        <div
                          key={kid.id}
                          data-group={kid.id}
                          className={invalidGroupIds.includes(kid.id) ? `${INVALID} animate-shake` : ""}
                        >
                          <GroupHeader
                            title={kid.title}
                            required={isReqGroup(kid)}
                            done={(selectedSides[kid.id]?.length ?? 0) > 0}
                            maxSelect={kid.maxSelect}
                            small
                          />
                          {renderOptions(kid, true)}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setExpanded((p) => ({ ...p, [group.id]: !p[group.id] }))}
            className="flex items-center gap-1 px-4 pb-4 pt-2 text-sm font-semibold"
          >
            {expanded[group.id] ? "Show less" : `See ${opts.length - 4} more`}
            <svg viewBox="0 0 24 24" className={`size-4 transition-transform ${expanded[group.id] ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        )}
      </>
    );
  };

  return (
    <div className="pb-2">
      {product.image && (
        <div className="relative h-56 w-full bg-muted sm:h-64">
          <Image
            priority
            src={product.image}
            alt={product.name}
            fill
            sizes="(min-width: 640px) 448px, 100vw"
            className="object-cover"
          />
        </div>
      )}
      <div className="px-4 pb-4 pt-4">
        <h2 className="text-2xl font-bold leading-tight tracking-tight">{product.name}</h2>
        <p className="mt-1 text-[15px]">{formatCurrency(product.priceInCents / 100)}</p>
        {product.description && (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{product.description}</p>
        )}
      </div>

      {topGroups.map((group) => {
        const required = isReqGroup(group);
        const sel = selectedSides[group.id]?.length ?? 0;
        // A parent reads "Done" only once its open follow-up is answered too.
        const kidsOpen = product.sideGroups.filter(
          (k) => isChild(k) && visible(k) && group.options.some((o) => o.label === k.showWhen),
        );
        const done = sel > 0 && kidsOpen.every((k) => !isReqGroup(k) || (selectedSides[k.id]?.length ?? 0) > 0);
        return (
          <section key={group.id} data-group={group.id} className="border-t-8 border-muted">
            <div className={invalidGroupIds.includes(group.id) ? `${INVALID} animate-shake` : ""}>
              <GroupHeader title={group.title} required={required} done={done} maxSelect={group.maxSelect} />
            </div>
            {renderOptions(group, false)}
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Main Dialog ---------------- */

export default function SchedulePickupDialog({
  open,
  onOpenChange,
  product,
  orderType
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product;
  orderType: "pickup" | "delivery" | null
}) {
  const [step, setStep] = useState<"details" | "addCard">("details");
  const [quantity, setQuantity] = useState(1);
  const [selectedSides, setSelectedSides] = useState<Record<string, string[]>>(
    {},
  );
  const [isLoading, setIsLoading] = useState(false);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [TimeExist, setTimeExist] = useState<boolean>(false);
  const [invalidGroupIds, setInvalidGroupIds] = useState<string[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const { mutate, cartItems } = useCart();

  useEffect(() => {
    if (cartItems && cartItems.length > 0) {
      const Day = cartItems[0].pickupDay; // convert string -> Date
      const time = cartItems[0].pickupTime;
      setSelectedDay(Day);
      setSelectedTime(time);
      setTimeExist(true);
    }
  }, [cartItems, selectedDay]);

  useEffect(() => {
    if (TimeExist) setStep("addCard");
  }, [TimeExist]);

  // Only groups the customer can currently see count: a hidden "Choose your
  // drink" is neither charged, required nor sent.
  const { visible } = groupVisibility(product.sideGroups, selectedSides);
  const liveSides: Record<string, string[]> = {};
  for (const g of product.sideGroups) {
    if (visible(g) && selectedSides[g.id]?.length) liveSides[g.id] = selectedSides[g.id];
  }

  let sidesTotal = 0;
  for (const g of product.sideGroups) {
    for (const optId of liveSides[g.id] ?? []) {
      sidesTotal += g.options.find((o) => o.id === optId)?.priceInCents ?? 0;
    }
  }
  const finalPrice = product.priceInCents + sidesTotal;

  const getMissingRequiredGroupIds = () =>
    product.sideGroups
      .filter((g) => isReqGroup(g) && visible(g))
      .filter((g) => (liveSides[g.id]?.length ?? 0) === 0)
      .map((g) => g.id);

  // Tapping "Choose N more" scrolls to the first unanswered group and nudges it.
  const showMissing = (ids: string[]) => {
    setInvalidGroupIds([]);
    requestAnimationFrame(() => {
      setInvalidGroupIds(ids);
      const el = scrollRef.current?.querySelector(`[data-group="${ids[0]}"]`) as HTMLElement | null;
      const box = scrollRef.current;
      if (el && box) {
        const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 64;
        box.scrollTo({ top, behavior: "smooth" });
      }
    });
  };

  const handleAddToCart = async () => {
    const missing = getMissingRequiredGroupIds();
    if (missing.length > 0) return showMissing(missing);

    setIsLoading(true);
    try {
      const res = await fetch("/api/cart/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          name: product.name,
          image: product.image,
          price: finalPrice,
          pickupDay: selectedDay,
          pickupTime: selectedTime,
          quantity,
          sides: liveSides,
        }),
      });

      const data = await res.json();
      // Revalidate the shared cart key so the nav badge + sidebar update
      // immediately (the bound mutate's first arg is DATA, not a key - passing a
      // key array here set bogus data and was the reason the count went stale).
      await mutate();
      router.refresh();
      toast(data.message);
      if (res.ok) onOpenChange(false);
    } catch {
      toast("Failed to add to cart");
    } finally {
      setIsLoading(false);
    }
  };

  const missingCount = getMissingRequiredGroupIds().length;
  const totalStr = formatCurrency((finalPrice * quantity) / 100);
  const solid = scrolled || !product.image;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger />
      {step === "addCard" ? (
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md [&>button:last-child]:hidden">
          {/* Close floats over the photo; the bar turns solid with the item name once scrolled. */}
          <div
            className={`absolute inset-x-0 top-0 z-10 flex h-14 items-center gap-3 px-3 transition-colors ${
              solid ? "border-b border-border bg-background" : ""
            }`}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => onOpenChange(false)}
              className={`grid size-9 shrink-0 place-items-center rounded-full transition-colors ${
                solid ? "bg-muted" : "bg-background shadow-md"
              }`}
            >
              <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <DialogTitle className={`truncate text-base font-bold transition-opacity ${solid ? "opacity-100" : "opacity-0"}`}>
              {product.name}
            </DialogTitle>
          </div>

          <div
            ref={scrollRef}
            onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 170)}
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${product.image ? "" : "pt-14"}`}
          >
            <AddProductCard
              product={product}
              selectedSides={selectedSides}
              setSelectedSides={setSelectedSides}
              invalidGroupIds={invalidGroupIds}
            />
          </div>

          <div className="flex items-center gap-2.5 border-t border-border bg-background px-3.5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
            <div className="flex h-12 items-center rounded-full border border-border">
              <button
                type="button"
                aria-label="One less"
                onClick={() => setQuantity((q) => (q > 1 ? q - 1 : 1))}
                className="grid h-12 w-10 place-items-center"
              >
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M5 12h14" /></svg>
              </button>
              <span className="min-w-4 text-center font-semibold tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="One more"
                onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                className="grid h-12 w-10 place-items-center"
              >
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </div>
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isLoading}
              className={`h-12 flex-1 rounded-full px-4 text-[15px] font-semibold transition-colors ${
                missingCount > 0 ? "bg-muted text-muted-foreground" : "bg-foreground text-background"
              }`}
            >
              {isLoading
                ? "Adding..."
                : missingCount > 0
                  ? `Choose ${missingCount} more · ${totalStr}`
                  : `Add ${quantity} to order · ${totalStr}`}
            </button>
          </div>
        </DialogContent>
      ) : (
        <DialogContent className="flex flex-col justify-between max-h-[95vh]">
          <div className="flex-1 h-full overflow-auto px-2">
            <PickupDetailsContent
              orderType={orderType}
              onComplete={() => setStep("addCard")}
            />
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
