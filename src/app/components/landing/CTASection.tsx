"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import ContactUSForm from "@/app/components/contactUs/ContactUsForm";
import Modal from "@/app/components//common/Modal"; // Import the modal component
import { useTranslation } from "@/lib/hook/useTranslation";
import { useGsapScope } from "@/lib/gsap/useGsapScope";

export default function CTASection() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const t = useTranslation();

  const openModal = () => setIsModalOpen(true);
  const closeModal = () => setIsModalOpen(false);

  // The closing ask. Rises as one block rather than line by line — at the end
  // of a long scroll the reader wants a single clear thing to do, not another
  // sequence to sit through.
  const scope = useGsapScope(({ q, root, reduced, gsap }) => {
    const targets = q("[data-reveal]");

    if (reduced) {
      gsap.set(targets, { opacity: 1, y: 0 });
      return;
    }

    gsap.fromTo(
      targets,
      { opacity: 0, y: 26 },
      {
        opacity: 1,
        y: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: "power3.out",
        scrollTrigger: { trigger: root, start: "top 75%", once: true },
      },
    );
  });

  return (
    <section
      ref={scope as React.RefObject<HTMLElement>}
      id='request-demo'
      className='px-4 py-10 md:px-8 md:py-16'
    >
      <div className='relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-emerald-900 px-6 py-14 text-center text-white shadow-2xl shadow-emerald-900/20 md:py-20'>
        <div aria-hidden='true' className='pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl' />
        <div aria-hidden='true' className='pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-emerald-300/10 blur-3xl' />
        <h2 data-reveal className='relative text-3xl md:text-5xl font-extrabold tracking-tight mb-5'>
          {t.landing.ctaTitle}
        </h2>

        <p
          data-reveal
          className='relative text-lg md:text-xl text-white/80 mb-8 max-w-2xl mx-auto'
        >
          {t.landing.ctaSubtitle}
        </p>

        <div className='relative flex flex-col sm:flex-row gap-4 justify-center'>
          <Button
            onClick={openModal}
            size='lg'
            className='rounded-full bg-white px-8 py-6 text-base text-emerald-800 shadow-lg hover:bg-white/90 md:text-lg'
          >
            {t.landing.guidedTour}
          </Button>
        </div>

        <p className='relative mt-5 text-xs md:text-sm text-white/70'>
          {t.landing.ctaFine}
        </p>
      </div>

      {/* Modal */}
      <Modal isOpen={isModalOpen} onClose={closeModal}>
        <ContactUSForm
          source='demo_request'
          title='Request for Your Free Demo'
          subtitle='Fill out the form and one of our specialists will reach out to you shortly.'
          buttonText='Demo Request'
          onSuccessClose={closeModal}
        />
      </Modal>
    </section>
  );
}
