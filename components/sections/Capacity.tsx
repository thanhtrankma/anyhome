"use client";

import { CheckCircle2, ClipboardCheck, Construction, DraftingCompass, Factory, Gavel, HardHat, ScanLine, Sofa, Truck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useState } from "react";

import { RailHint } from "@/components/site/mobile-ui";
import { Reveal, SectionHeading, StaggerGroup, StaggerItem } from "@/components/site/motion";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SiteContent } from "@/lib/content";
import { equipmentGroupLabels } from "@/lib/data";
import type { Equipment, EquipmentGroup } from "@/lib/types";
import { cn } from "@/lib/utils";

const serviceIcons = { drafting: DraftingCompass, sofa: Sofa, hardhat: HardHat, clipboard: ClipboardCheck, gavel: Gavel } as const;

type GroupFilter = EquipmentGroup | "all";

/** Thiết bị chưa có ảnh thật → biểu tượng theo nhóm */
const groupIcons = { machinery: Truck, formwork: Construction, survey: ScanLine, workshop: Factory } as const;

export function Capacity({ equipments, content }: { equipments: Equipment[]; content: SiteContent["capacity"] }) {
  const { services, deliveryCapabilities, workflow } = content;
  const [group, setGroup] = useState<GroupFilter>("all");
  const visible = group === "all" ? equipments : equipments.filter((e) => e.group === group);

  return (
    <section id="capacity" className="relative overflow-hidden bg-navy-950 py-14 text-white sm:py-24 lg:py-32">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(var(--color-gold-300)_1px,transparent_1px),linear-gradient(90deg,var(--color-gold-300)_1px,transparent_1px)] [background-size:64px_64px]"
      />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          tone="light"
          eyebrow={content.eyebrow}
          title={content.title}
          description={content.description}
        />

        {/* Lĩnh vực hoạt động */}
        <StaggerGroup
          className={cn(
            "rail mt-8 sm:mt-14 md:grid-cols-2 md:gap-px md:overflow-hidden md:rounded-2xl md:bg-white/10",
            // 5 lĩnh vực vừa 1 hàng trên desktop; tablet: thẻ lẻ cuối cùng trải hết hàng
            services.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4",
            "md:max-lg:[&>*:last-child:nth-child(odd)]:col-span-2",
          )}
        >
          {services.map((s) => {
            const Icon = serviceIcons[s.icon] ?? DraftingCompass;
            return (
              <StaggerItem key={s.title} className="group relative bg-navy-950 p-6 transition-colors duration-300 hover:bg-navy-900 max-md:rounded-2xl max-md:border max-md:border-white/10 sm:p-7 lg:p-6">
                <span className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-gold-300 transition-transform duration-300 group-hover:scale-x-100" />
                <Icon className="size-8 text-gold-300 sm:size-10" strokeWidth={1.3} />
                <h3 className="mt-4 text-lg font-semibold sm:mt-6">{s.title}</h3>
                <ul className="mt-4 space-y-2 text-sm text-navy-200">
                  {s.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
        <RailHint count={services.length} tone="light" />

        {content.tenderTitle && <TenderDetail content={content} />}

        {/* Năng lực triển khai + quy trình */}
        <div className="mt-12 grid gap-10 sm:mt-24 sm:gap-14 lg:grid-cols-2">
          <Reveal className="relative min-w-0">
            <div className="relative hidden aspect-[4/3] overflow-hidden rounded-2xl sm:block">
              <Image src={content.image} alt="Đội thi công Anyhome tại công trường" fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/10" />
              <p className="absolute right-6 bottom-6 left-6 text-lg font-medium text-gold-100 sm:text-2xl">
                {content.quote}
              </p>
            </div>
            <h3 className="text-xl font-bold sm:hidden">Năng lực triển khai</h3>
            <ul className="mt-4 grid gap-3 sm:mt-8 sm:grid-cols-2">
              {deliveryCapabilities.map((c) => (
                <li key={c} className="flex gap-3 text-sm text-navy-100">
                  <CheckCircle2 className="size-5 shrink-0 text-gold-300" />
                  {c}
                </li>
              ))}
            </ul>
          </Reveal>

          <div className="min-w-0">
            <h3 className="text-xl font-bold sm:text-3xl">{content.workflowTitle}</h3>
            <p className="mt-2 text-sm text-navy-200">{content.workflowSubtitle}</p>
            <StaggerGroup className="rail rail-narrow mt-5 sm:mt-8 md:grid-cols-1 md:gap-1" step={0.1}>
              {workflow.map((w) => (
                <StaggerItem key={w.step + w.title} className="group flex gap-4 rounded-xl p-4 transition-colors hover:bg-white/5 max-md:border max-md:border-white/10 sm:gap-5">
                  <span className="text-2xl leading-none font-bold text-gold-300/60 transition-colors group-hover:text-gold-300 sm:text-3xl">{w.step}</span>
                  <div>
                    <h4 className="font-semibold">{w.title}</h4>
                    <p className="mt-1 text-sm text-navy-200">{w.desc}</p>
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>
            <RailHint count={workflow.length} tone="light" />
          </div>
        </div>

        {/* Danh mục thiết bị */}
        <div className="mt-14 sm:mt-24">
          <SectionHeading compact tone="light" eyebrow="Máy móc & Thiết bị" title={content.equipmentTitle} />
          <Tabs value={group} onValueChange={(v) => setGroup(v as GroupFilter)} className="mt-6 sm:mt-8">
            {/* Không xuống dòng: thiếu chỗ thì cuộn ngang thay vì vỡ khung bo tròn */}
            <TabsList className="-mx-4 w-[calc(100%+2rem)] justify-start gap-1 overflow-x-auto rounded-none bg-transparent px-4 [scrollbar-width:none] group-data-horizontal/tabs:h-auto sm:mx-0 sm:w-fit sm:max-w-full sm:rounded-full sm:bg-white/5 sm:p-1">
              {(["all", ...Object.keys(equipmentGroupLabels)] as GroupFilter[]).map((g) => (
                <TabsTrigger
                  key={g}
                  value={g}
                  className="h-10 flex-none rounded-full border border-white/10 px-4 whitespace-nowrap text-navy-100 hover:text-white data-active:border-gold-300 data-active:bg-gold-300 data-active:text-navy-900 sm:h-9 sm:border-0"
                >
                  {g === "all" ? "Tất cả" : equipmentGroupLabels[g]}
                  <span className="ml-1.5 text-xs opacity-60 tabular-nums">
                    {g === "all" ? equipments.length : equipments.filter((e) => e.group === g).length}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <motion.ul layout className="rail mt-6 sm:mt-8 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {visible.map((e) => {
                const Icon = groupIcons[e.group] ?? HardHat;
                return (
                  <motion.li
                    layout
                    key={e.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.3 }}
                    className="group flex gap-4 rounded-xl border border-white/10 bg-navy-900/80 p-4 transition-colors duration-300 hover:border-gold-300/40 hover:bg-navy-900"
                  >
                    <div className="relative grid size-16 shrink-0 sm:size-20 place-items-center overflow-hidden rounded-lg border border-white/10 bg-linear-to-br from-navy-800 to-navy-950">
                      {e.image ? (
                        <Image src={e.image} alt={e.name} fill sizes="80px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
                      ) : (
                        <Icon className="size-7 text-gold-300/80 sm:size-8" strokeWidth={1.3} aria-hidden />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <p className="text-[11px] font-medium tracking-wide text-gold-300/80 uppercase">{equipmentGroupLabels[e.group]}</p>
                      <h3 className="mt-0.5 leading-snug font-semibold">{e.name}</h3>
                      <p className="mt-0.5 text-sm text-navy-200">{e.spec}</p>
                      <div className="mt-auto flex items-baseline justify-between gap-3 pt-2 text-xs text-navy-300">
                        <span>
                          <strong className="text-base text-gold-300 tabular-nums">{e.quantity.toLocaleString("vi-VN")}</strong> {e.unit}
                        </span>
                        <span className="truncate">Xuất xứ: {e.origin}</span>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </motion.ul>
          <RailHint count={visible.length} tone="light" />
        </div>
      </div>
    </section>
  );
}

/** Chi tiết lĩnh vực đấu thầu. Mỗi ý viết dạng "Tên dịch vụ: mô tả" — phần trước dấu ":" được in đậm. */
function TenderDetail({ content }: { content: SiteContent["capacity"] }) {
  return (
    <Reveal className="mt-10 rounded-2xl border border-white/10 bg-navy-900/60 p-5 sm:mt-16 sm:p-8 lg:p-10">
      <h3 className="text-xl font-bold sm:text-3xl">{content.tenderTitle}</h3>
      <p className="mt-3 max-w-4xl text-sm leading-relaxed text-navy-200">{content.tenderIntro}</p>
      <div className="mt-6 grid gap-8 border-t border-white/10 pt-6 sm:mt-8 sm:pt-8 lg:grid-cols-2 lg:gap-12">
        {content.tenderGroups.map((g) => (
          <div key={g.title} className="min-w-0">
            <h4 className="font-semibold text-gold-200 sm:text-lg">{g.title}</h4>
            <p className="mt-2 text-sm leading-relaxed text-navy-200">{g.intro}</p>
            <ul className="mt-4 space-y-3">
              {g.items.map((it) => {
                const [name, ...rest] = it.split(":");
                return (
                  <li key={it} className="flex gap-3 text-sm leading-relaxed text-navy-200">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gold-300" />
                    <span>
                      {rest.length > 0 ? (
                        <>
                          <strong className="font-semibold text-white">{name}:</strong>
                          {rest.join(":")}
                        </>
                      ) : (
                        it
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {content.tenderQuote && (
        <p className="mt-8 border-l-2 border-gold-300 pl-4 text-sm text-navy-200">
          {content.tenderQuoteIntro}
          <strong className="mt-1 block text-base font-semibold text-gold-100 sm:text-lg">{content.tenderQuote}</strong>
        </p>
      )}
    </Reveal>
  );
}
