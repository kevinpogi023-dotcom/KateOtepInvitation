// ============================================
// First screen: the envelope gate stays hidden (a small spinner shows
// instead) until its logo, envelope and fonts have loaded, so it never
// appears half-drawn. On a very slow connection it shows anyway after a
// few seconds.
// ============================================
(function() {
    const root = document.documentElement;
    function imageReady(img) {
        if (!img) return Promise.resolve();
        const loaded = img.complete ? Promise.resolve() : new Promise(function(done) {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
        });
        return loaded.then(function() { return img.decode ? img.decode().catch(function() {}) : null; });
    }
    const fonts = document.fonts && document.fonts.load ? Promise.all([
        "400 1em 'Parfumerie Script Pro'", "400 1em Cinzel", "500 1em Cinzel",
        "400 1em Garamond", "400 1em 'Cormorant Garamond'"
    ].map(function(f) { return document.fonts.load(f).catch(function() {}); })) : Promise.resolve();
    function within(ms, p) { return Promise.race([p, new Promise(function(r) { setTimeout(r, ms); })]); }

    within(9000, Promise.all([fonts,
        imageReady(document.querySelector('.gate-logo')),
        imageReady(document.querySelector('.gate-envelope-img'))]))
        .then(function() { root.classList.add('gate-ready'); });

    // The invitation's pictures (data-src / data-srcset in index.html) wait
    // until the envelope is opened, so the first screens get the whole
    // connection; then they are all given their real address and load.
    // Safari ignores an image's width/height proportions until it has a real
    // address, so a waiting photo would be drawn at its full pixel width
    // (e.g. 3808px) and the photo strips would measure far too long and race.
    // Give each waiting picture its proportions up front.
    // In a <picture>, phones may show a different picture (a <source>) with
    // its own shape: use the size of the one that will show, and once it
    // has loaded let the photo's own shape take over (a squashed 2nd
    // anniversary polaroid on phones came from using the desktop picture's).
    document.querySelectorAll('img[data-src][width][height]').forEach(function(img) {
        let sizeFrom = img;
        if (img.parentElement && img.parentElement.tagName === 'PICTURE') {
            const sources = img.parentElement.querySelectorAll('source[width][height]');
            for (let i = 0; i < sources.length; i++) {
                const media = sources[i].getAttribute('media');
                if (!media || window.matchMedia(media).matches) { sizeFrom = sources[i]; break; }
            }
            img.addEventListener('load', function() { img.style.aspectRatio = ''; }, { once: true });
        }
        const w = parseFloat(sizeFrom.getAttribute('width'));
        const h = parseFloat(sizeFrom.getAttribute('height'));
        if (w > 0 && h > 0 && !img.style.aspectRatio) img.style.aspectRatio = w + ' / ' + h;
    });

    // Photo strips and other layouts measure themselves on 'load' and
    // 'resize'; the photos now arrive after the page's load, so ask them to
    // measure again as photos come in (at most a few times a second).
    let remeasureTimer = null;
    function remeasure() {
        if (remeasureTimer) return;
        remeasureTimer = setTimeout(function() {
            remeasureTimer = null;
            window.dispatchEvent(new Event('resize'));
        }, 250);
    }
    function releasePhotos() {
        setTimeout(function() {
            document.querySelectorAll('source[data-srcset]').forEach(function(src) {
                src.srcset = src.getAttribute('data-srcset');
                src.removeAttribute('data-srcset');
            });
            document.querySelectorAll('img[data-defer]').forEach(function(img) {
                img.removeAttribute('data-defer');
                if (img.hasAttribute('data-src')) {
                    img.addEventListener('load', remeasure, { once: true });
                    img.src = img.getAttribute('data-src');
                    img.removeAttribute('data-src');
                }
            });
        }, 400);
    }
    if (root.classList.contains('invitation-revealed')) releasePhotos();
    else document.addEventListener('invitation:revealed', releasePhotos, { once: true });
})();

// ============================================
// Invitation Gate - envelope landing screen
// shown before the invitation. Clicking the
// envelope plays an opening animation, fades
// the gate out, then reveals the site beneath.
// ============================================
(function() {
    const gate = document.getElementById('invitation-gate');
    const envelope = document.getElementById('openInvitation');
    const saveTheDate = document.getElementById('save-the-date');

    // Hero text fades in line by line once the invitation is revealed
    // (uses the .reveal / .is-visible styles from the scroll reveal).
    const heroText = document.querySelectorAll(
        '#hero .welcome-text, #hero .couple-line, #hero .couple-amp, ' +
        '#hero .wedding-date, #hero .wedding-location, #hero .add-to-calendar-wrap'
    );
    const animateHero = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let heroRevealed = false;
    if (animateHero) heroText.forEach(function(el) { el.classList.add('reveal'); });

    function revealHero() {
        if (heroRevealed) return;
        heroRevealed = true;
        // Let other features (e.g. the music hint) know the invitation is now showing
        document.documentElement.classList.add('invitation-revealed');
        document.dispatchEvent(new CustomEvent('invitation:revealed'));
        if (!animateHero) return;
        heroText.forEach(function(el, i) {
            el.style.animationDelay = (i * 0.25) + 's';
            el.classList.add('is-visible');
        });
    }

    if (!gate || !envelope) {
        revealHero();
        return;
    }

    // Shrink the whole gate (logo, names, envelope, 'Click to Open') when the
    // browser window is too short for it, e.g. 1920 screens at 125% scaling.
    const gateContent = gate.querySelector('.gate-content');
    function fitGate() {
        if (!gateContent) return;
        let scale;
        if (document.documentElement.classList.contains('ipad')) {
            // iPads also scale the gate itself up (style.css, html.ipad), so
            // measure on the screen: the gate as drawn, before this shrink,
            // against the window less the same 24px margin at the gate's scale
            const z = (parseFloat(getComputedStyle(document.documentElement).zoom) || 1) *
                      (parseFloat(getComputedStyle(gate).zoom) || 1);
            const shown = parseFloat(gate.style.getPropertyValue('--gate-scale')) || 1;
            const natural = gateContent.getBoundingClientRect().height / shown;
            scale = Math.min(1, (window.innerHeight - 24 * z) / natural);
        } else {
            // Wide screens are scaled up (see Index.html), so measure in page units
            const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
            const room = window.innerHeight / zoom - 24;
            scale = Math.min(1, room / gateContent.offsetHeight);
        }
        gate.style.setProperty('--gate-scale', scale.toFixed(3));
    }
    fitGate();
    window.addEventListener('load', fitGate);
    window.addEventListener('resize', fitGate);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitGate);

    // Set to true to play the save-the-date video after the envelope opens.
    const PLAY_TRANSITION_VIDEO = false;

    // Keep the page locked at the top while the gate and the video are showing,
    // so the invitation always starts at the hero.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    document.documentElement.classList.add('scroll-locked');
    let opened = false;
    let unlocked = false;

    function unlockScroll() {
        if (unlocked) return;
        unlocked = true;
        window.scrollTo(0, 0);
        document.documentElement.classList.remove('scroll-locked');
    }

    function playSaveTheDate() {
        if (!PLAY_TRANSITION_VIDEO || !saveTheDate) return;
        const video = document.getElementById('transitionVideo');

        saveTheDate.style.display = 'flex';
        saveTheDate.classList.add('active');

        let finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            window.scrollTo(0, 0);
            unlockScroll();
            revealHero();
            saveTheDate.classList.add('fading-out');
            setTimeout(function() {
                saveTheDate.style.display = 'none';
                // A tap can end it early, so stop the hidden video from playing on
                if (video) video.pause();
            }, 600);
        }

        if (video) {
            const isDesktop = window.matchMedia('(min-width: 901px)').matches;
            const src = isDesktop ? 'videos/desktop.mp4' : 'videos/mobile.mp4';
            if (!video.src || video.src.indexOf(src) === -1) {
                video.src = src;
                video.load();
            }
            video.currentTime = 0;
            // Play the save-the-date video at 1.25x speed
            const NORMAL_RATE = 1.25;
            // A tap fast-forwards at this speed to the video's next part (see below),
            // easing in at LANDING_RATE for the last LANDING_SECONDS.
            const SKIP_RATE = 6;
            const LANDING_RATE = 2;
            const LANDING_SECONDS = 0.8;
            let skipTo = null;
            function skipRate() {
                return skipTo - video.currentTime > LANDING_SECONDS ? SKIP_RATE : LANDING_RATE;
            }
            video.defaultPlaybackRate = NORMAL_RATE;
            video.playbackRate = NORMAL_RATE;
            video.addEventListener('play', function() {
                video.playbackRate = skipTo === null ? NORMAL_RATE : skipRate();
            });
            const playPromise = video.play();
            if (playPromise && playPromise.catch) {
                playPromise.catch(function() {
                    // Autoplay was blocked - fall back to a fixed delay
                    setTimeout(finish, 4000);
                });
            }
            video.addEventListener('ended', finish, { once: true });

            // Tap the video to move on to its next part, like tapping through stories;
            // a tap on the last part opens the invitation. Both videos share one
            // timeline: "Save the Date", Joseph, and Kate, then the photo + date.
            // It fast-forwards to the next part rather than seeking there: the videos
            // only have a keyframe every 5s, so a seek stalls (and flashes) while the
            // phone decodes its way up to the new spot.
            // The last part is the exception: it starts just after the final keyframe,
            // so seeking there is quick, and fast-forwarding past that keyframe can make
            // Safari's WebKit jump to the end of the video.
            const PART_STARTS = [4, 7.5, 10.5]; // seconds into the video
            const LAST_KEYFRAME = 10;
            function watchSkip() {
                if (finished || skipTo === null) return;
                if (video.currentTime >= skipTo) {
                    skipTo = null;
                    video.playbackRate = NORMAL_RATE;
                    return;
                }
                if (video.playbackRate !== skipRate()) video.playbackRate = skipRate();
                requestAnimationFrame(watchSkip);
            }
            saveTheDate.addEventListener('click', function() {
                if (finished) return;
                // Another tap while fast-forwarding moves on one more part
                const from = skipTo === null ? video.currentTime + 0.1 : skipTo;
                const next = PART_STARTS.find(function(t) { return t > from; });
                if (next === undefined) {
                    finish();
                    return;
                }
                if (video.paused) {
                    const resume = video.play();
                    if (resume && resume.catch) resume.catch(function() {});
                }
                if (next > LAST_KEYFRAME) {
                    skipTo = null;
                    video.playbackRate = NORMAL_RATE;
                    video.currentTime = next;
                    return;
                }
                const watching = skipTo !== null;
                skipTo = next;
                video.playbackRate = skipRate();
                if (!watching) requestAnimationFrame(watchSkip);
            });
        } else {
            setTimeout(finish, 4000);
        }
    }

    // If the envelope is tapped while the gate's text is still typing/fading
    // in, fast-forward the rest of it (all together, so it keeps its order)
    // and open the envelope once every line is showing.
    const GATE_TEXT = '.gate-logo, .gate-eyebrow, .gate-from, .gate-names, .gate-cta';
    const FAST_FORWARD_MS = 600;

    function finishGateText() {
        // The typing reveals run on each line's ::after cover, which
        // el.getAnimations() leaves out, so look through all of the page's
        // animations for the ones on these lines (or their covers).
        if (!document.getAnimations) return Promise.resolve();
        const lines = Array.from(gate.querySelectorAll(GATE_TEXT));
        const running = document.getAnimations().filter(function(anim) {
            const target = anim.effect && anim.effect.target;
            return target && lines.indexOf(target) !== -1 && anim.playState !== 'finished';
        });
        if (!running.length) return Promise.resolve();

        // They all started together, so the latest end is how much is left
        const left = Math.max.apply(null, running.map(function(anim) {
            return anim.effect.getComputedTiming().endTime - anim.currentTime;
        }));
        const rate = Math.max(2, left / FAST_FORWARD_MS);
        running.forEach(function(anim) { anim.playbackRate = rate; });

        const allDone = Promise.all(running.map(function(anim) {
            return anim.finished.catch(function() {});
        }));
        // Never hold the envelope closed for long, whatever the browser does
        const fallback = new Promise(function(resolve) { setTimeout(resolve, FAST_FORWARD_MS + 900); });
        return Promise.race([allDone, fallback]);
    }

    function openInvitation() {
        if (opened) return;
        opened = true;

        finishGateText().then(function() {
            envelope.classList.add('opening');

            setTimeout(function() {
                gate.classList.add('gate-hidden');
                playSaveTheDate();
            }, 450);

            setTimeout(function() {
                gate.style.display = 'none';
                // With no transition video, unlock and reveal the hero as the gate fades away.
                if (!PLAY_TRANSITION_VIDEO || !saveTheDate) {
                    unlockScroll();
                    revealHero();
                }
            }, 1150);
        });
    }

    // Reopened from the Facebook / Messenger / Instagram app to add the
    // wedding to a calendar (?cal=google or ?cal=apple, see Add to
    // Calendar below): no envelope, the invitation shows straight away.
    // Remembered for this browser tab, so coming back from the calendar
    // (the ?cal= is gone by then) shows the invitation too.
    const CALENDAR_VISIT = 'jk-calendar-visit';
    let fromCalendar = /[?&]cal=(google|apple)(&|$)/.test(location.search);
    try {
        if (fromCalendar) sessionStorage.setItem(CALENDAR_VISIT, '1');
        else fromCalendar = sessionStorage.getItem(CALENDAR_VISIT) === '1';
    } catch (e) {}
    if (fromCalendar) {
        opened = true;
        gate.style.display = 'none';
        unlockScroll();
        revealHero();
        return;
    }

    envelope.addEventListener('click', openInvitation);
})();

// ============================================
// Attire Grid - remove (not just hide) the extra
// outfit photo cells on mobile so their images
// never load on small screens. Desktop is untouched
// since this only runs when the mobile breakpoint matches.
// ============================================
if (window.matchMedia('(max-width: 900px)').matches) {
    document.addEventListener('DOMContentLoaded', function() {
        const selectors = [
            '.attire-photo-men-1',
            '.attire-photo-men-2',
            '.attire-photo-men-3',
            '.attire-photo-women-4',
            '.attire-photo-women-5',
            '.attire-photo-women-6',
            '.attire-photo-men-4',
            '.attire-photo-men-5',
            '.attire-photo-men-6'
        ];
        selectors.forEach(function(selector) {
            const cell = document.querySelector('.attire-grid > ' + selector);
            if (cell) cell.remove();
        });

        // Add 1 empty box (no photo yet) below the existing mobile cells
        const grid = document.querySelector('.attire-grid');
        if (grid) {
            const extra1 = document.createElement('div');
            extra1.className = 'attire-cell attire-photo attire-extra-box-1';
            grid.appendChild(extra1);
        }

        function divideIntoSixBoxes(el, images) {
            if (!el) return;
            for (let i = 0; i < 6; i++) {
                const sub = document.createElement('div');
                sub.className = 'attire-sub-box';
                if (images && images[i]) {
                    sub.style.backgroundImage = "url('images/" + images[i] + "')";
                    // e.g. attire-sub-women5 - the CSS sizes each photo by this class
                    sub.classList.add('attire-sub-' + images[i].replace('.png', ''));
                }
                el.appendChild(sub);
            }
        }

        // Women follow the colour swatches above them: Butter Yellow, Yellow
        // Orange, Pumpkin Orange on the first row; Petal Pink, Coral Pink,
        // Matcha Green on the second. Men stay men1-3 then men4-6.

        // Divide the 3rd child (women-3) into 6 equal sub-boxes
        divideIntoSixBoxes(document.querySelector('.attire-grid > .attire-photo-women-3'), [
            'women5.png', 'women6.png', 'women2.png',
            'men1.png', 'men2.png', 'men3.png'
        ]);

        // Divide the 4th child (extra box) into 6 equal sub-boxes
        divideIntoSixBoxes(document.querySelector('.attire-grid > .attire-extra-box-1'), [
            'women3.png', 'women4.png', 'women1.png',
            'men4.png', 'men5.png', 'men6.png'
        ]);

        // Add the wedding-colors reminder text into the 2nd child (women-2)
        const women2 = document.querySelector('.attire-grid > .attire-photo-women-2');
        if (women2) {
            const caption = document.createElement('p');
            caption.className = 'attire-women2-caption';
            caption.textContent = 'Guests are respectfully requested to follow our wedding colors.';
            women2.appendChild(caption);
        }

        // Move the white and yellow flowers into the hero section on phones
        // (tablets 600-900px keep them in place)
        if (window.matchMedia('(max-width: 599px)').matches) {
            const hero = document.querySelector('#hero');
            const yellowFlower = document.querySelector('.story-yellowflower');
            const whiteFlower = document.querySelector('.story-whiteflower');
            if (hero && yellowFlower) hero.appendChild(yellowFlower);
            if (hero && whiteFlower) hero.appendChild(whiteFlower);
        }
    });
}

// ============================================
// Burger Menu Toggle
// ============================================
function toggleMenu() {
    const burger = document.querySelector('.burger-menu');
    const mobileMenu = document.querySelector('.mobile-menu');
    
    burger.classList.toggle('active');
    mobileMenu.classList.toggle('active');
    
    if (mobileMenu.classList.contains('active')) {
        document.body.style.overflow = 'hidden';
    } else {
        document.body.style.overflow = '';
    }
}

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const href = this.getAttribute('href');
        // A bare "#" (e.g. the map card) has its own click handler
        if (!href || href === '#') return;
        const target = document.querySelector(href);
        
        if (target) {
            const mobileMenu = document.querySelector('.mobile-menu');
            const burger = document.querySelector('.burger-menu');
            
            if (mobileMenu && mobileMenu.classList.contains('active')) {
                mobileMenu.classList.remove('active');
                burger.classList.remove('active');
                document.body.style.overflow = '';
            }
            
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

// RSVP button functionality
const rsvpButtons = document.querySelectorAll('.rsvp-btn');
rsvpButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const mobileMenu = document.querySelector('.mobile-menu');
        const burger = document.querySelector('.burger-menu');
        
        if (mobileMenu && mobileMenu.classList.contains('active')) {
            mobileMenu.classList.remove('active');
            burger.classList.remove('active');
            document.body.style.overflow = '';
        }
        
        const rsvpSection = document.getElementById('rsvp');
        if (rsvpSection) {
            rsvpSection.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

// Parallax effect for hero background (GPU-composited via transform).
// Only with a mouse or trackpad: on touch screens (iPhone Safari above all)
// the page scrolls on its own thread and a script-moved background lags
// behind the finger, which makes the hero judder, so it stays still there.
const heroEl = document.querySelector('.hero');
const parallaxOn = window.matchMedia('(hover: hover) and (pointer: fine)');
let parallaxTicking = false;
let parallaxLast = null;

function updateParallax() {
    parallaxTicking = false;
    if (!heroEl) return;
    if (!parallaxOn.matches) {
        if (parallaxLast !== null) heroEl.style.removeProperty('--parallax-y');
        parallaxLast = null;
        return;
    }
    // Wide screens are scaled up (see Index.html), so measure in page units.
    // The zoom is read from the inline style Index.html sets, which does not
    // make the browser recalculate styles on every frame.
    const zoom = parseFloat(document.documentElement.style.zoom) || 1;
    const scrolled = Math.max(0, window.pageYOffset / zoom);
    const y = Math.round(Math.min(scrolled, window.innerHeight / zoom) * 3) / 10;
    if (y === parallaxLast) return;
    parallaxLast = y;
    heroEl.style.setProperty('--parallax-y', y + 'px');
}

window.addEventListener('scroll', () => {
    if (parallaxTicking || !heroEl) return;
    parallaxTicking = true;
    requestAnimationFrame(updateParallax);
}, { passive: true });
if (parallaxOn.addEventListener) parallaxOn.addEventListener('change', updateParallax);

// Gift List Modal
(() => {
    const overlay = document.getElementById('giftModalOverlay');
    const modal = document.getElementById('giftModal');
    const closeBtn = document.getElementById('giftModalClose');
    const scrollThumb = document.getElementById('giftModalScrollThumb');
    const openBtns = [
        document.getElementById('giftListBtnDesktop'),
        document.getElementById('giftListBtnMobile')
    ];

    if (!overlay) return;

    const updateScrollThumb = () => {
        if (!modal || !scrollThumb) return;
        const { scrollTop, scrollHeight, clientHeight } = modal;
        if (scrollHeight <= clientHeight) {
            scrollThumb.style.height = '0px';
            return;
        }
        const trackHeight = clientHeight - 32; // matches track's top/bottom inset
        const thumbHeight = 90;
        const maxThumbTop = trackHeight - thumbHeight;
        const thumbTop = (scrollTop / (scrollHeight - clientHeight)) * maxThumbTop;
        scrollThumb.style.height = `${thumbHeight}px`;
        scrollThumb.style.top = `${thumbTop}px`;
    };

    const openModal = (e) => {
        if (e) e.preventDefault();
        if (modal) modal.scrollTop = 0;
        overlay.classList.add('active');
        document.documentElement.classList.add('modal-open');
        requestAnimationFrame(updateScrollThumb);
    };

    const closeModal = () => {
        overlay.classList.remove('active');
        document.documentElement.classList.remove('modal-open');
    };

    openBtns.forEach(btn => btn && btn.addEventListener('click', openModal));
    if (closeBtn) {
        closeBtn.addEventListener('click', closeModal);
        closeBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            closeModal();
        });
    }

    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && overlay.classList.contains('active')) closeModal();
    });

    if (modal) {
        modal.addEventListener('scroll', updateScrollThumb, { passive: true });
    }
    window.addEventListener('resize', updateScrollThumb);
})();

// ============================================
// Gift Reservations - connected to a Google Sheet
// via a Google Apps Script Web App. Each name below
// must match the sheet's "Product Category" column;
// the script reads/writes its "Taken?" and "Name"
// columns. See gift-reservations-setup.md for the
// Apps Script code and deployment steps.
// ============================================
(() => {
    const GIFT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbx0cNlaSnMh9qUbTv_6Lq19bXEXDJeKeJoyQIDULkrWJf7pwfcpX2eBvkcZOd7DWHKK/exec';
    const GIFT_PLACEHOLDER_IMG = 'images/gift-placeholder.svg';
    const grid = document.getElementById('giftGrid');
    if (!grid) return;

    const GIFT_ITEMS = [
        { name: 'Portable Power Station', img: 'images/portable.png', url: 'https://ph.ecoflow.com/products/delta-3-portable-power-station?variant=52064529219894#&gid=1&pid=1' },
        { name: 'Coffee Machine', img: 'compressedimages/coffeemaker.png', url: 'https://shopee.ph/HiBREW-H1B-Capsules-Coffee-Machine-6-in-1-Hot-Cold-Brew-Espresso-Dolce-Gusto-Nespresso-Powder-i.1368443613.29612631881' },
        { name: 'Oven Toaster / Airfryer', img: 'images/oventoaster.png', url: 'https://shopee.ph/Eureka-20L-Air-Fryer-Oven-High-Capacity-Electric-Toaster-Bake-Grill-EEAO-20L-i.1461663903.28334659912' },
        { name: 'Dishwashing Machine', img: GIFT_PLACEHOLDER_IMG, url: 'https://ph.shp.ee/ZTxEqMuE' },
        { name: 'Rice Cooker', img: 'images/ricecooker.png', url: '#' },
        { name: 'Microwave', img: 'images/microwave.png', url: 'https://shopee.ph/Midea-20L-Inverter-Quattro-Series-Mechanical-Microwave-Oven-(Black)-i.129365759.25314855728' },
        { name: 'Blender', img: 'compressedimages/blender.png', url: 'https://shopee.ph/PHILIPS-Blender-HR2041-10-4-Star-Blade-1-Speed-Setting-and-Pulse-Smoothie-Juicer-1L-450W-i.296368531.10092029415' },
        { name: 'Vacuum Cleaner', img: 'images/vacuum.png', url: 'https://shopee.ph/Deerma-VC20-Plus-Vacuum-Cleaner-Handheld-Cordless-Stick-Aspirator-Lightweight-Vacuum-5500Pa-i.330250330.5062121543' },
        { name: 'Robot Vacuum', img: 'images/robotvacuum.png', url: 'https://shopee.ph/-BESTSELLER-eufy-by-Anker-Omni-C20-Robot-Vacuum-Mop-All-in-One-Station-7000Pa-Suction-i.251064806.41060236254' },
        { name: 'Air Purifier', img: 'compressedimages/airpurifier.png', url: 'https://shopee.ph/Levoit-Core-P350-Pet-Care-Air-Purifier-Effective-33-m%C2%B2-H13-True-HEPA-Filter-i.512761824.14987528183' },
        { name: 'Water Purifier', img: GIFT_PLACEHOLDER_IMG, url: 'https://ph.shp.ee/qWzDv8xw' },
        { name: 'Humidifier', img: 'images/humidifier.png', url: 'https://shopee.ph/Deerma-PX310W-Humidifier-Essential-Oil-Diffuser-Aromatherapy-Diffuser-3-Speed-Timing-300ML-i.330250330.25934694381' },
        { name: 'Charging Station', img: 'compressedimages/chargingstation.png', url: 'https://shopee.ph/UGREEN-200W-GaN-Charger-8-in-1-Desktop-Laptop-Fast-Charging-Stand-For-iPhone-16-15-Pro-Max-Macbook-Air-Xiaomi-Samsung-Tablets-i.98350209.44450804183' },
        { name: 'Washing Machine', img: GIFT_PLACEHOLDER_IMG, url: '#' },
        { name: 'Dryer', img: GIFT_PLACEHOLDER_IMG, url: '#' },
        { name: 'Smart Fan', img: GIFT_PLACEHOLDER_IMG, url: '#' },
        { name: 'Indoor Camera', img: 'images/indoorcamera.png', url: 'https://shopee.ph/IMOU-Ranger-Dual-Pro-Dual-Lens-CCTV-Wireless-Security-Indoor-Camera-Connect-Cellphone-WiFi-Audio-i.1357126550.43150148436' },
        { name: 'Cat Automatic Dry Food Machine', img: 'images/dryfoodmachine.png', url: 'https://shopee.ph/Rojeco-2L-Automatic-Cat-Feeder-Button-WIFI-Version-Dog-Food-Dispenser-Smart-Control-Timed-Feeder-i.549150104.17998285051' },
        { name: 'Cat Automatic Wet Food Machine', img: 'compressedimages/catautomoatic.png', url: 'https://shopee.ph/ROJECO-Automatic-Wet-Food-Feeder-for-Pets-With-Ice-box-6-Meal-Feeder-with-Programmable-Timer-For-Cats-and-Dogs-i.549150104.29663558229' },
        { name: 'Cat Water Fountain', img: 'compressedimages/catwater fountain.png', url: 'https://shopee.ph/product/549150104/28456000237' },
        { name: 'Tool Set (Hammer, Screwdriver, Etc)', img: GIFT_PLACEHOLDER_IMG, url: '#' },
        { name: 'Extension Cord', img: 'images/extensioncord.png', url: 'https://shopee.ph/Deli-Universal-Hole-Vertical-Socket-4-8-12-Group-1A2C-1.6-3M-Extension-Cord-ET764-i.332268558.26237053153' },
        { name: 'Rechargeable Battery', img: 'images/rechargablebatt.png', url: 'https://shopee.ph/imuto-Rechargeable-AA-AAA-Battery-Li-ion-with-Charger-8-Pcs-1.5V-3000-1300mwh-Camera-Batteries-i.1407241126.28631254458' },
        { name: 'Philips Oneturn Iron Steamer', img: 'images/ironsteamer.png', url: '#' }
    ];

    const VIEW_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M10 14L14.5 9.5M9 6H5a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-4M14 4h6v6M20 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const RESERVE_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 12v9H4v-9M2 7h20v5H2V7zM12 22V7M12 7C10 2 6 2 6 5s3 2 6 2zM12 7c2-5 6-5 6-2s-3 2-6 2z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    GIFT_ITEMS.forEach(function(item) {
        const card = document.createElement('div');
        card.className = 'gift-card';
        card.dataset.gift = item.name;
        card.innerHTML =
            '<div class="gift-card-img-wrap">' +
                '<img src="' + item.img + '" alt="' + item.name + '" class="gift-card-img">' +
                '<span class="gift-card-reserved-stamp">Reserved</span>' +
            '</div>' +
            '<div class="gift-card-body">' +
                '<p class="gift-card-name">' + item.name + '</p>' +
                '<span class="gift-card-badge" hidden>&check; Reserved</span>' +
                '<div class="gift-card-actions">' +
                    // " Gift" is hidden on phones, where the buttons read just "View" / "Reserve"
                    '<a href="' + item.url + '" class="gift-card-view-btn" target="_blank" rel="noopener">' + VIEW_ICON + '<span class="gift-card-btn-label"> View<span class="gift-card-btn-extra"> Gift</span></span></a>' +
                    '<button type="button" class="gift-card-reserve-btn">' + RESERVE_ICON + '<span class="gift-card-btn-label"> Reserve<span class="gift-card-btn-extra"> Gift</span></span></button>' +
                '</div>' +
            '</div>';
        grid.appendChild(card);
    });

    const cards = Array.from(grid.querySelectorAll('.gift-card'));
    let pendingCard = null;

    const reserveOverlay = document.getElementById('reserveModalOverlay');
    const reserveClose = document.getElementById('reserveModalClose');
    const reserveCancel = document.getElementById('reserveModalCancel');
    const reserveConfirm = document.getElementById('reserveModalConfirm');
    const reserveNameInput = document.getElementById('reserveNameInput');
    const reserveEmailInput = document.getElementById('reserveEmailInput');

    function renderReserved(card) {
        // Grayed card + "Reserved" stamp on the photo; no "Reserved by" badge,
        // so guests' names aren't shown. CSS hides the Reserve Gift button.
        card.classList.add('is-reserved');
    }

    function giftKey(name) {
        return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    // The Apps Script takes ~2s to answer, so the status is fetched as soon as
    // the page loads (not when the gift list opens), and the last answer is
    // kept in localStorage so returning guests see it instantly.
    const GIFT_STATUS_CACHE_KEY = 'giftStatusCache';
    let giftStatusLoading = false;

    function applyGiftStatus(data) {
        // data is expected as: { "Product Category": { reserved: true, reservedBy: "Name" }, ... }
        // Keys are compared loosely (case/spacing/punctuation) to match the sheet.
        const byKey = {};
        Object.keys(data).forEach(function(k) { byKey[giftKey(k)] = data[k]; });
        cards.forEach(function(card) {
            const info = byKey[giftKey(card.dataset.gift)];
            // Toggle (not just add) so a gift un-ticked in the sheet becomes available again.
            card.classList.toggle('is-reserved', !!(info && info.reserved));
        });
        grid.classList.remove('is-loading-status');
    }

    function loadGiftStatus() {
        if (!GIFT_SCRIPT_URL || GIFT_SCRIPT_URL.indexOf('PASTE_YOUR') === 0) {
            console.warn('Gift list is not connected to a spreadsheet yet - set GIFT_SCRIPT_URL in main.js.');
            return;
        }
        if (giftStatusLoading) return;
        giftStatusLoading = true;
        fetch(GIFT_SCRIPT_URL + '?action=list')
            .then(function(res) { return res.json(); })
            .then(function(data) {
                applyGiftStatus(data);
                try { localStorage.setItem(GIFT_STATUS_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
            })
            .catch(function(err) {
                console.error('Could not load gift reservation status:', err);
                grid.classList.remove('is-loading-status');
            })
            .then(function() { giftStatusLoading = false; });
    }

    // Show the last known status right away; until the first answer arrives on
    // a first visit, Reserve buttons are disabled so nobody picks a taken gift.
    let cachedStatus = null;
    try { cachedStatus = JSON.parse(localStorage.getItem(GIFT_STATUS_CACHE_KEY)); } catch (e) {}
    if (cachedStatus) {
        applyGiftStatus(cachedStatus);
    } else {
        grid.classList.add('is-loading-status');
    }
    loadGiftStatus();

    function openReserveModal(card) {
        pendingCard = card;
        if (reserveNameInput) reserveNameInput.value = '';
        if (reserveEmailInput) reserveEmailInput.value = '';
        if (reserveConfirm) {
            reserveConfirm.disabled = false;
            reserveConfirm.textContent = 'Reserve Gift';
        }
        if (reserveOverlay) reserveOverlay.classList.add('active');
        if (reserveNameInput) reserveNameInput.focus();
    }

    function closeReserveModal() {
        pendingCard = null;
        if (reserveOverlay) reserveOverlay.classList.remove('active');
    }

    const thankYouOverlay = document.getElementById('thankYouModalOverlay');
    const thankYouGuestName = document.getElementById('thankYouGuestName');
    const thankYouGiftName = document.getElementById('thankYouGiftName');

    function openThankYouModal(guestName, giftName) {
        if (!thankYouOverlay) return;
        // textContent (not innerHTML) since the name is typed by the guest.
        if (thankYouGuestName) thankYouGuestName.textContent = guestName;
        if (thankYouGiftName) thankYouGiftName.textContent = giftName;
        thankYouOverlay.classList.add('active');
    }

    function closeThankYouModal() {
        if (thankYouOverlay) thankYouOverlay.classList.remove('active');
    }

    ['thankYouModalClose', 'thankYouModalDone'].forEach(function(id) {
        const btn = document.getElementById(id);
        if (btn) btn.addEventListener('click', closeThankYouModal);
    });
    if (thankYouOverlay) {
        thankYouOverlay.addEventListener('click', function(e) {
            if (e.target === thankYouOverlay) closeThankYouModal();
        });
    }

    grid.addEventListener('click', function(e) {
        const reserveBtn = e.target.closest('.gift-card-reserve-btn');
        if (reserveBtn && !grid.classList.contains('is-loading-status')) {
            openReserveModal(reserveBtn.closest('.gift-card'));
        }
    });

    if (reserveClose) reserveClose.addEventListener('click', closeReserveModal);
    if (reserveCancel) reserveCancel.addEventListener('click', closeReserveModal);
    if (reserveOverlay) {
        reserveOverlay.addEventListener('click', function(e) {
            if (e.target === reserveOverlay) closeReserveModal();
        });
    }
    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Escape') return;
        if (reserveOverlay && reserveOverlay.classList.contains('active')) closeReserveModal();
        closeThankYouModal();
    });

    if (reserveConfirm) {
        reserveConfirm.addEventListener('click', function() {
            if (!pendingCard) return;
            const giftName = pendingCard.dataset.gift;
            const name = reserveNameInput ? reserveNameInput.value.trim() : '';
            const email = reserveEmailInput ? reserveEmailInput.value.trim() : '';

            if (!name) {
                reserveNameInput.focus();
                return;
            }

            if (!GIFT_SCRIPT_URL || GIFT_SCRIPT_URL.indexOf('PASTE_YOUR') === 0) {
                // TEST MODE: no spreadsheet connected yet, so just preview the
                // reserved look locally (not saved, resets on page refresh).
                renderReserved(pendingCard, name);
                closeReserveModal();
                openThankYouModal(name, giftName);
                return;
            }

            const card = pendingCard;
            reserveConfirm.disabled = true;
            reserveConfirm.textContent = 'Saving...';

            fetch(GIFT_SCRIPT_URL, {
                method: 'POST',
                mode: 'cors',
                cache: 'no-cache',
                headers: { 'Content-Type': 'text/plain' },
                redirect: 'follow',
                body: JSON.stringify({ action: 'reserve', item: giftName, name: name, email: email })
            })
                .then(function(res) { return res.json(); })
                .then(function(result) {
                    if (result.success) {
                        renderReserved(card, name);
                        closeReserveModal();
                        openThankYouModal(name, giftName);
                    } else if (/already reserved/i.test(result.message || '')) {
                        // Another guest got this gift first (the sheet's lock let
                        // only one through) - show it as taken and refresh the rest.
                        renderReserved(card);
                        closeReserveModal();
                        loadGiftStatus();
                        alert('Sorry, another guest has just reserved this gift. Please choose another one from the list. Thank you!');
                    } else {
                        alert(result.message || 'That gift may have just been reserved by someone else - please refresh and check.');
                        reserveConfirm.disabled = false;
                        reserveConfirm.textContent = 'Reserve Gift';
                    }
                })
                .catch(function(err) {
                    console.error('Could not save gift reservation:', err);
                    alert('Unable to reserve this gift right now. Please try again.');
                    reserveConfirm.disabled = false;
                    reserveConfirm.textContent = 'Reserve Gift';
                });
        });
    }

    const giftListBtns = [
        document.getElementById('giftListBtnDesktop'),
        document.getElementById('giftListBtnMobile')
    ];
    giftListBtns.forEach(function(btn) {
        if (btn) btn.addEventListener('click', function() {
            // Refetch every time the modal opens (not just once) so a gift
            // someone else just reserved shows up-to-date instead of stale.
            loadGiftStatus();
        });
    });

    // While the gift list is open, re-check every 15s so gifts other guests
    // reserve meanwhile turn gray without a refresh. Skipped while the tab is
    // hidden so idle tabs don't eat into the Apps Script quota.
    const GIFT_POLL_MS = 15000;
    const giftOverlay = document.getElementById('giftModalOverlay');
    setInterval(function() {
        if (document.hidden) return;
        if (!giftOverlay || !giftOverlay.classList.contains('active')) return;
        loadGiftStatus();
    }, GIFT_POLL_MS);
})();

// Add animation on scroll for elements
const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
        }
    });
}, observerOptions);

document.querySelectorAll('.fade-in').forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(30px)';
    el.style.transition = 'opacity 0.8s ease, transform 0.8s ease';
    observer.observe(el);
});

// Close mobile menu when clicking outside
document.addEventListener('click', (e) => {
    const burger = document.querySelector('.burger-menu');
    const mobileMenu = document.querySelector('.mobile-menu');
    
    if (mobileMenu && mobileMenu.classList.contains('active') && 
        !burger.contains(e.target) && 
        !mobileMenu.contains(e.target)) {
        mobileMenu.classList.remove('active');
        burger.classList.remove('active');
        document.body.style.overflow = '';
    }
});

// Close mobile menu on window resize
window.addEventListener('resize', () => {
    if (window.matchMedia('(min-width: 901px)').matches) {
        const mobileMenu = document.querySelector('.mobile-menu');
        const burger = document.querySelector('.burger-menu');
        
        if (mobileMenu && mobileMenu.classList.contains('active')) {
            mobileMenu.classList.remove('active');
            burger.classList.remove('active');
            document.body.style.overflow = '';
        }
    }
});

// ============================================
// RSVP FORM FUNCTIONALITY
// ============================================

let foundGuests = [];
let selectedGuest = null;
let currentWeddingCode = 'OK27';
let currentPartyId = null;
let currentExistingResponses = [];
let attendingForDietary = [];

document.addEventListener('DOMContentLoaded', function() {
    const continueBtn = document.getElementById('continueBtn');
    const selectBtn = document.getElementById('selectBtn');
    const rsvpForm = document.getElementById('rsvpForm');
    const searchName = document.getElementById('searchName');
    const searchError = document.getElementById('searchError');
    const backBtn2 = document.getElementById('backBtn2');
    const backBtn3 = document.getElementById('backBtn3');
    
    // Guest list, so Continue answers instantly instead of waiting for the
    // database:
    //  - the names are kept on the phone (localStorage), so a returning guest
    //    can be matched straight away;
    //  - the full list is downloaded in the background shortly after the page
    //    opens (and again when the guest nears RSVP or taps the name box, if
    //    the copy is over 2 minutes old).
    // Only ids and names are kept on the phone - no answers or emails.
    const PARTIES_CACHE_KEY = 'rsvpParties_' + currentWeddingCode;
    let savedParties = null;   // names from the last visit
    let liveParties = null;    // full list from this visit
    let liveAt = 0;
    let livePromise = null;
    try {
        const c = JSON.parse(localStorage.getItem(PARTIES_CACHE_KEY));
        if (c && Array.isArray(c.list)) savedParties = c.list;
    } catch (e) {}

    // Read straight from Firestore's web (REST) address: one quick request,
    // instead of the Firebase library, which first has to open a connection
    // (about 1-1.5 s on a first visit). Only names and answers are asked for.
    const FS_URL = 'https://firestore.googleapis.com/v1/projects/' + firebaseConfig.projectId +
        '/databases/(default)/documents';
    function fsValue(v) {
        if (!v) return null;
        if ('stringValue' in v) return v.stringValue;
        if ('booleanValue' in v) return v.booleanValue;
        if ('integerValue' in v) return Number(v.integerValue);
        if ('doubleValue' in v) return v.doubleValue;
        if ('nullValue' in v) return null;
        if ('timestampValue' in v) return v.timestampValue;
        if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsValue);
        if ('mapValue' in v) return fsFields(v.mapValue.fields);
        return null;
    }
    function fsFields(fields) {
        const out = {};
        Object.keys(fields || {}).forEach(k => { out[k] = fsValue(fields[k]); });
        return out;
    }
    const PARTY_FIELDS = ['namesSearch', 'members', 'rsvpResponses'];

    function fetchPartiesFromSdk() {
        return db.collection('parties')
            .where('weddingCode', '==', currentWeddingCode)
            .get()
            .then(snapshot => {
                const list = [];
                snapshot.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
                return list;
            });
    }
    function fetchPartiesFromRest() {
        return fetch(FS_URL + ':runQuery?key=' + encodeURIComponent(firebaseConfig.apiKey), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ structuredQuery: {
                from: [{ collectionId: 'parties' }],
                where: { fieldFilter: { field: { fieldPath: 'weddingCode' }, op: 'EQUAL',
                                        value: { stringValue: currentWeddingCode } } },
                select: { fields: PARTY_FIELDS.map(f => ({ fieldPath: f })) }
            } })
        }).then(r => {
            if (!r.ok) throw new Error('RSVP list: HTTP ' + r.status);
            return r.json();
        }).then(rows => rows.filter(row => row.document).map(row => ({
            id: row.document.name.split('/').pop(),
            ...fsFields(row.document.fields)
        })));
    }

    function fetchParties() {
        if (livePromise) return livePromise;
        // fall back to the Firebase library if the quick request fails
        livePromise = fetchPartiesFromRest()
            .catch(() => fetchPartiesFromSdk())
            .then(list => {
                liveParties = list;
                liveAt = Date.now();
                livePromise = null;
                try {
                    localStorage.setItem(PARTIES_CACHE_KEY, JSON.stringify({ list: list.map(d => ({
                        id: d.id,
                        namesSearch: d.namesSearch || [],
                        members: (d.members || []).map(m => ({ name: m.name }))
                    })) }));
                } catch (e) {}
                return list;
            })
            .catch(err => { livePromise = null; throw err; });
        return livePromise;
    }
    function preloadParties() {
        if (!liveParties || Date.now() - liveAt > 120000) fetchParties().catch(() => {});
    }

    // Re-read the one party that was found and update the attending/declined
    // badges if they differ (the list may be from a few minutes ago).
    function refreshPartyResponses(partyId) {
        const mask = PARTY_FIELDS.map(f => 'mask.fieldPaths=' + f).join('&');
        fetch(FS_URL + '/parties/' + encodeURIComponent(partyId) + '?' + mask +
              '&key=' + encodeURIComponent(firebaseConfig.apiKey))
            .then(r => r.ok ? r.json() : null)
            .then(doc => {
                if (!doc || currentPartyId !== partyId) return;
                // don't redraw the list once the guest has started choosing
                if (document.querySelector('#step2 input[type="radio"]:checked')) return;
                const responses = fsFields(doc.fields).rsvpResponses || [];
                if (JSON.stringify(responses) === JSON.stringify(currentExistingResponses)) return;
                currentExistingResponses = responses;
                displayGuestList(foundGuests, currentExistingResponses);
            }).catch(() => {});
    }

    preloadParties();   // start as soon as the page opens
    searchName.addEventListener('focus', preloadParties);
    searchName.addEventListener('input', preloadParties);
    const rsvpSectionEl = document.getElementById('rsvp');
    if (rsvpSectionEl && 'IntersectionObserver' in window) {
        const rsvpNear = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) preloadParties();
        }, { rootMargin: '150% 0px' });
        rsvpNear.observe(rsvpSectionEl);
    }

    // Step 1: Search for guest
    continueBtn.addEventListener('click', async function() {
        const name = searchName.value.trim();
        
        if (!name) {
            showError('Please enter a name');
            return;
        }
        
        searchError.style.display = 'none';
        const searchWords = name.toLowerCase().split(/\s+/).filter(Boolean);
        const findIn = list => list.filter(data =>
            data.namesSearch && data.namesSearch.some(n => searchWords.every(word => n.includes(word))));

        function showParty(party) {
            currentPartyId = party.id;
            foundGuests = party.members.map(m => ({ name: m.name }));
            currentExistingResponses = party.rsvpResponses || [];
            displayGuestList(foundGuests, currentExistingResponses);
            showStep(2);
            refreshPartyResponses(party.id);
        }

        // Instant: match against the list already on the phone
        const quickList = liveParties || savedParties;
        if (quickList) {
            const quick = findIn(quickList);
            const liveIsFresh = liveParties && Date.now() - liveAt < 120000;
            if (quick.length === 1) {
                preloadParties();
                showParty(quick[0]);
                return;
            }
            if (quick.length > 1 || liveIsFresh) {
                if (quick.length > 1) showError('More than one guest matches that name. Please enter your full name (first and last) to narrow it down.');
                else showError('Name not found. Please check the spelling or contact the couple.');
                return;
            }
            // not found in an older copy: check the latest list before saying so
        }

        continueBtn.disabled = true;
        continueBtn.textContent = 'Searching...';
        try {
            const matches = findIn(await fetchParties());
            if (matches.length === 1) {
                showParty(matches[0]);
            } else if (matches.length > 1) {
                showError('More than one guest matches that name. Please enter your full name (first and last) to narrow it down.');
            } else {
                showError('Name not found. Please check the spelling or contact the couple.');
            }
        } catch (error) {
            console.error('Search error:', error);
            showError('Unable to search. Please try again or contact the couple.');
        } finally {
            continueBtn.disabled = false;
            continueBtn.textContent = 'Continue';
        }
    });
    
    // Step 2: Select guest from list
    selectBtn.addEventListener('click', function() {
        const guestResponses = [];

        foundGuests.forEach((guest, index) => {
            const selectedRadio = document.querySelector(`input[name="guest-${index}-attendance"]:checked`);
            if (selectedRadio) {
                guestResponses.push({ name: guest.name, attendance: selectedRadio.value });
            }
            // Unselected members remain pending — they can search their own name later
        });

        if (guestResponses.length === 0) {
            alert('Please select attendance for at least one person.');
            return;
        }

        selectedGuest = {
            guests: guestResponses,
            primaryGuest: foundGuests[0]
        };

        // Everyone attending: answered "Will Attend" now, or already attending from an earlier RSVP
        attendingForDietary = foundGuests
            .filter(g => {
                const now = guestResponses.find(r => r.name === g.name);
                if (now) return now.attendance === 'yes';
                const before = currentExistingResponses.find(r => r.name === g.name);
                return before && before.attendance === 'yes';
            })
            .map(g => {
                const before = currentExistingResponses.find(r => r.name === g.name);
                const saved = before && before.dietary && before.dietary !== 'None' ? before.dietary : '';
                return { name: g.name, saved: saved };
            });
        setupDietaryFields(attendingForDietary);
        showStep(3);
    });
    
    // Back buttons
    backBtn2.addEventListener('click', function() {
        resetForm();
        showStep(1);
    });

    backBtn3.addEventListener('click', function() {
        showStep(2);
    });
    
    // Step 3: Submit RSVP
    rsvpForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        if (!selectedGuest) {
            alert('Please select a guest first');
            return;
        }
        
        const submitBtn = rsvpForm.querySelector('.rsvp-submit-btn');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';

        try {
            const dietaryByName = collectDietary(attendingForDietary);

            // Fetch existing responses to preserve unselected members
            const partyDoc = await db.collection('parties').doc(currentPartyId).get();
            const existingData = partyDoc.data();
            const existing = existingData.rsvpResponses || [];

            // Merge: new responses override existing ones, others stay
            const merged = [...existing];
            selectedGuest.guests.forEach(newR => {
                const idx = merged.findIndex(r => r.name === newR.name);
                if (idx >= 0) merged[idx] = newR;
                else merged.push(newR);
            });

            // Save each attending guest's dietary restrictions on their own response (blank = "None")
            merged.forEach((r, i) => {
                if (r.attendance === 'yes' && r.name in dietaryByName) {
                    merged[i] = { ...r, dietary: dietaryByName[r.name] || 'None' };
                } else if (r.attendance !== 'yes' && 'dietary' in r) {
                    const copy = { ...r };
                    delete copy.dietary;
                    merged[i] = copy;
                }
            });

            // Party is fully submitted only when all members have responded
            const allMembers = existingData.members || [];
            const allResponded = allMembers.every(m => merged.some(r => r.name === m.name));

            const guestEmail = document.getElementById('email').value.trim();
            // Party-level summary of everyone's restrictions, e.g. "Kate: Vegetarian; Joseph: No shellfish"
            const dietary = merged
                .filter(r => r.attendance === 'yes' && r.dietary)
                .map(r => r.name + ': ' + r.dietary)
                .join('; ');

            await db.collection('parties').doc(currentPartyId).update({
                rsvpSubmitted: allResponded,
                rsvpResponses: merged,
                email: guestEmail,
                dietary: dietary,
                submittedAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            notifyOrganizer({
                partyName: existingData.partyName || '',
                party: allMembers.map(m => m.name),
                answeredNow: selectedGuest.guests.map(g => g.name),
                responses: merged,
                email: guestEmail,
                allResponded: allResponded
            });

            showRsvpSuccess();
            resetForm();
            showStep(1);
        } catch (error) {
            console.error('Submission error:', error);
            alert('Unable to submit RSVP. Please try again or contact the couple.');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit RSVP';
        }
    });
});

// ============================================
// Email the organizer after each RSVP, through EmailJS (emailjs.com) -
// the same EmailJS account, service and template as the Mon & Karlla site.
// Who receives it and the wording are set in the EmailJS template.
// ============================================
const EMAILJS_PUBLIC_KEY = 'qMOb5mz9ZYuG4o5Qf';
const EMAILJS_SERVICE_ID = 'service_8f9ubzf';
const EMAILJS_TEMPLATE_ID = 'template_834att2';

function notifyOrganizer(rsvp) {
    if (!EMAILJS_PUBLIC_KEY || !EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID) return;
    const names = answer => rsvp.responses
        .filter(r => r.attendance === answer)
        .map(r => r.name).join(', ') || 'None';
    const dietary = rsvp.responses
        .filter(r => r.attendance === 'yes' && r.dietary && r.dietary !== 'None')
        .map(r => r.name + ': ' + r.dietary).join('; ') || 'None';
    // Sent in the background: the RSVP is already saved, so a failed email
    // never shows the guest an error.
    fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
            service_id: EMAILJS_SERVICE_ID,
            template_id: EMAILJS_TEMPLATE_ID,
            user_id: EMAILJS_PUBLIC_KEY,
            template_params: {
                // the fields the template uses
                party_name: rsvp.partyName || rsvp.party.join(', '),
                attending: names('yes'),
                declining: names('no'),
                guest_email: rsvp.email || 'Not provided',
                dietary: dietary
            }
        })
    }).then(r => {
        if (!r.ok) r.text().then(t => console.warn('Email notification failed:', r.status, t));
    }).catch(err => console.warn('Email notification failed:', err));
}

// Display guest list with each guest's existing RSVP status
function displayGuestList(guests, existingResponses = []) {
    const guestList = document.getElementById('guestList');

    if (!guestList) {
        console.error('Guest list container not found');
        return;
    }

    guestList.innerHTML = '';

    guests.forEach((guest, index) => {
        const existing = existingResponses.find(r => r.name === guest.name);
        const status = existing?.attendance; // 'yes', 'no', or undefined (pending)

        const guestItem = document.createElement('div');
        guestItem.className = 'guest-attendance-item';

        // Name + current status badge
        const nameRow = document.createElement('div');
        nameRow.className = 'guest-name-row';

        const nameLabel = document.createElement('span');
        nameLabel.className = 'guest-name-label';
        nameLabel.textContent = guest.name;

        const badge = document.createElement('span');
        if (status === 'yes') {
            badge.className = 'rsvp-status-badge badge-attending';
            badge.textContent = '✓ Attending';
        } else if (status === 'no') {
            badge.className = 'rsvp-status-badge badge-declined';
            badge.textContent = '✗ Not Attending';
        } else {
            badge.className = 'rsvp-status-badge badge-pending';
            badge.textContent = '· Pending';
        }

        nameRow.appendChild(nameLabel);
        nameRow.appendChild(badge);
        guestItem.appendChild(nameRow);

        // Show radio buttons for pending and not-attending (can change mind), hide for attending
        if (status !== 'yes') {
            const radioContainer = document.createElement('div');
            radioContainer.className = 'guest-radio-group';

            const attendLabel = document.createElement('label');
            attendLabel.className = 'guest-radio-label';
            const attendRadio = document.createElement('input');
            attendRadio.type = 'radio';
            attendRadio.name = `guest-${index}-attendance`;
            attendRadio.value = 'yes';
            attendLabel.appendChild(attendRadio);
            attendLabel.appendChild(document.createTextNode(' Will Attend'));

            const notAttendLabel = document.createElement('label');
            notAttendLabel.className = 'guest-radio-label';
            const notAttendRadio = document.createElement('input');
            notAttendRadio.type = 'radio';
            notAttendRadio.name = `guest-${index}-attendance`;
            notAttendRadio.value = 'no';
            notAttendRadio.checked = status === 'no';
            notAttendLabel.appendChild(notAttendRadio);
            notAttendLabel.appendChild(document.createTextNode(' Will Not Attend'));

            radioContainer.appendChild(attendLabel);
            radioContainer.appendChild(notAttendLabel);
            guestItem.appendChild(radioContainer);
        }

        guestList.appendChild(guestItem);

        // Add separator line except for last item
        if (index < guests.length - 1) {
            const separator = document.createElement('div');
            separator.className = 'guest-separator';
            guestList.appendChild(separator);
        }
    });
}

// Step 3 dietary restrictions: one box for a single attending guest,
// one box per person when 2+ guests are attending, hidden if nobody attends.
const dietaryDrafts = {};

function setupDietaryFields(attending) {
    const single = document.getElementById('dietarySingle');
    const perGuest = document.getElementById('dietaryPerGuest');
    const container = document.getElementById('dietaryGuestFields');
    const singleBox = document.getElementById('dietaryRestrictions');

    // Remember anything already typed before rebuilding the boxes
    container.querySelectorAll('textarea[data-guest]').forEach(t => {
        dietaryDrafts[t.dataset.guest] = t.value;
    });

    if (attending.length >= 2) {
        single.style.display = 'none';
        perGuest.style.display = '';
        container.innerHTML = '';
        attending.forEach((person, i) => {
            const wrap = document.createElement('div');
            wrap.className = 'dietary-guest';

            const label = document.createElement('label');
            label.htmlFor = 'dietary-guest-' + i;
            label.textContent = person.name;

            const box = document.createElement('textarea');
            box.id = 'dietary-guest-' + i;
            box.rows = 2;
            box.placeholder = 'e.g., Vegetarian, No shellfish, Gluten-free';
            box.dataset.guest = person.name;
            box.value = person.name in dietaryDrafts ? dietaryDrafts[person.name] : person.saved;

            wrap.appendChild(label);
            wrap.appendChild(box);
            container.appendChild(wrap);
        });
    } else {
        perGuest.style.display = 'none';
        container.innerHTML = '';
        single.style.display = attending.length === 1 ? '' : 'none';
        if (attending.length === 1 && !singleBox.value) singleBox.value = attending[0].saved;
    }
}

function collectDietary(attending) {
    const byName = {};
    if (attending.length >= 2) {
        document.querySelectorAll('#dietaryGuestFields textarea[data-guest]').forEach(t => {
            byName[t.dataset.guest] = t.value.trim();
        });
    } else if (attending.length === 1) {
        byName[attending[0].name] = document.getElementById('dietaryRestrictions').value.trim();
    }
    return byName;
}

function showStep(stepNumber) {
    console.log('Showing step:', stepNumber);
    
    // Hide all steps and remove active class
    document.querySelectorAll('.rsvp-step').forEach(step => {
        step.style.display = 'none';
        step.classList.remove('active');
    });
    
    // Show the requested step
    const targetStep = document.getElementById(`step${stepNumber}`);
    if (targetStep) {
        targetStep.style.display = 'block';
        
        // Add active class after a tiny delay for animation
        setTimeout(() => {
            targetStep.classList.add('active');
        }, 10);
        
        console.log('Step', stepNumber, 'is now visible');
        
        // Scroll to step
        setTimeout(() => {
            targetStep.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 100);
    } else {
        console.error('Step', stepNumber, 'not found');
    }
}

function showError(message) {
    const searchError = document.getElementById('searchError');
    searchError.textContent = message;
    searchError.style.display = 'block';
}

function resetForm() {
    document.getElementById('searchName').value = '';
    document.getElementById('searchError').style.display = 'none';
    document.getElementById('rsvpForm').reset();
    document.getElementById('dietaryGuestFields').innerHTML = '';
    Object.keys(dietaryDrafts).forEach(k => delete dietaryDrafts[k]);
    foundGuests = [];
    selectedGuest = null;
    currentExistingResponses = [];
    attendingForDietary = [];
}

// ============================================
// RSVP Success Modal
// ============================================
function showRsvpSuccess() {
    const modal = document.getElementById('rsvpSuccessModal');
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeRsvpSuccess() {
    const modal = document.getElementById('rsvpSuccessModal');
    modal.classList.remove('active');
    document.body.style.overflow = '';
}

// ============================================
// FAQ Accordion Functionality
// ============================================
document.addEventListener('DOMContentLoaded', function() {
    const faqItems = document.querySelectorAll('.faq-item');
    
    faqItems.forEach(item => {
        const question = item.querySelector('.faq-question');
        
        question.addEventListener('click', function() {
            item.classList.toggle('active');
        });
    });
});

// ============================================
// Add to Calendar - hero button (replaces the
// old scroll-down indicator)
// ============================================
(function() {
    const wrap = document.getElementById('addToCalendarWrap');
    const btn = document.getElementById('addToCalendarBtn');
    const menu = document.getElementById('addToCalendarMenu');
    if (!wrap || !btn || !menu) return;

    // The Google Calendar and .ics links live in Index.html so they work
    // even if other scripts fail; this only toggles the menu.
    function closeMenu() {
        menu.hidden = true;
    }

    btn.addEventListener('click', function(e) {
        e.stopPropagation();
        menu.hidden = !menu.hidden;
    });

    document.addEventListener('click', function(e) {
        if (!wrap.contains(e.target)) closeMenu();
    });

    // Add to Calendar works in Safari and Chrome, but not inside the
    // Facebook, Messenger or Instagram app's own browser. There, tapping an
    // option reopens the invitation in the phone's browser (Safari on
    // iPhone/iPad, Chrome on Android) with ?cal=google or ?cal=apple, and
    // the invitation then does what the guest picked (below). If the phone
    // didn't switch browsers, a short tip explains how to do it by hand.
    const ua = navigator.userAgent || '';
    const inAppBrowser = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram/i.test(ua);
    const iOS = /iPhone|iPad|iPod/.test(ua) || (/^Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    const googleLink = document.getElementById('addToCalendarGoogle');
    const icsLink = document.getElementById('addToCalendarIcs');
    const choices = { google: googleLink, apple: icsLink };

    function absolute(link) {
        return new URL(link.getAttribute('href'), location.href).href;
    }

    // Opened with ?cal=... in Safari / Chrome (from the app's browser): go
    // straight to the option the guest picked. The ?cal= is taken off the
    // address first, so coming back to the invitation or reloading it
    // doesn't do it again. (Inside the app it stays, so "Open in external
    // browser" from the app's menu still carries the pick.)
    const params = new URLSearchParams(location.search);
    const picked = params.get('cal');
    if (picked !== null && !inAppBrowser) {
        params.delete('cal');
        const rest = params.toString();
        history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
        const link = choices[picked];
        if (link) {
            // A page that moves on while it's still loading takes its own
            // place in the history, so Back would skip the invitation. The
            // extra entry is what the calendar takes; Back from the calendar
            // comes back to the invitation (without the envelope, see the
            // Invitation Gate above).
            history.pushState(history.state, '', location.href);
            window.location.href = absolute(link);
            return;
        }
    }

    if (!inAppBrowser || (!iOS && !android)) return;

    const tip = document.createElement('p');
    tip.className = 'add-to-calendar-tip';
    tip.hidden = true;
    tip.textContent = iOS
        ? 'If nothing opened: tap ••• at the top right, choose "Open in external browser", then tap Add to Calendar again.'
        : 'If nothing opened: tap ⋮ at the top right, choose "Open in Chrome", then tap Add to Calendar again.';
    menu.appendChild(tip);

    // This invitation's address, with the guest's pick added
    function invitationWith(choice) {
        const url = new URL(location.href);
        url.hash = '';
        url.searchParams.set('cal', choice);
        return url;
    }

    // iPhone/iPad: Safari (x-safari-https:, iOS 17 and later).
    // Android: Chrome (an intent:// link for Chrome).
    function inPhoneBrowser(url) {
        if (iOS) return 'x-safari-' + url.href;
        return 'intent://' + url.host + url.pathname + url.search +
            '#Intent;scheme=' + url.protocol.replace(':', '') + ';package=com.android.chrome;end';
    }

    // Android, Google Calendar: the Google Calendar app, on its "new event"
    // screen, filled in. It's Google's add-event web link, handed to the
    // Calendar app (which opens those links). Chrome would show Google's
    // web page instead: Chrome only hands a link to an app when the guest
    // tapped it, and there the invitation opens it by itself.
    // Without the app, the invitation reloads here with ?cal=google and
    // goes on to Chrome (below).
    function inGoogleCalendarApp() {
        const g = new URL(absolute(googleLink));
        return 'intent://' + g.host + '/calendar/event' + g.search +
            '#Intent;scheme=https;package=com.google.android.calendar;' +
            'S.browser_fallback_url=' + encodeURIComponent(invitationWith('google').href) + ';end';
    }

    function openPick(choice) {
        if (android && choice === 'google') return inGoogleCalendarApp();
        return inPhoneBrowser(invitationWith(choice));
    }

    // Did the phone switch to Safari / Chrome? Then the page is hidden for
    // a moment. (Timers can wait until the guest comes back to the app, so
    // "is the page visible now" alone would show the tip every time.)
    let left = false;
    document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'hidden') left = true;
    });
    window.addEventListener('pagehide', function() { left = true; });
    window.addEventListener('blur', function() { left = true; });

    function go(url) {
        tip.hidden = true;
        left = false;
        window.location.href = url;
        setTimeout(function() {
            if (!left && document.visibilityState === 'visible') tip.hidden = false;
        }, 1500);
    }

    Object.keys(choices).forEach(function(choice) {
        const link = choices[choice];
        if (!link) return;
        link.addEventListener('click', function(e) {
            e.preventDefault();
            // the pick goes in the address too, so "Open in external
            // browser" from the app's menu carries it if nothing opens
            history.replaceState(history.state, '', invitationWith(choice).href);
            go(openPick(choice));
        });
    });

    // Android, back here with ?cal=google: the Google Calendar app isn't
    // on the phone, so the invitation goes on to Chrome with the pick
    if (android && picked === 'google' && googleLink) {
        menu.hidden = false;
        go(inPhoneBrowser(invitationWith('google')));
    }
})();

// ============================================
// Venue Map Modal - opened from the "Click the
// map" card in the Wedding Schedule section
// ============================================
(function() {
    const trigger = document.getElementById('mapCardLink');
    const overlay = document.getElementById('mapModalOverlay');
    const closeBtn = document.getElementById('mapModalClose');
    if (!trigger || !overlay) return;

    function openModal(e) {
        e.preventDefault();
        overlay.classList.add('active');
        document.documentElement.classList.add('modal-open');
    }

    function closeModal() {
        overlay.classList.remove('active');
        document.documentElement.classList.remove('modal-open');
    }

    trigger.addEventListener('click', openModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    overlay.addEventListener('click', function(e) {
        if (e.target === overlay) closeModal();
    });

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && overlay.classList.contains('active')) closeModal();
    });
})();
// ============================================
// Scroll reveal - fade section content in as it
// scrolls into view. Elements only get hidden
// here, so without JS everything stays visible.
// ============================================
(function() {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const selectors = [
        '#story .our-love-story-title',
        '#story .story-started-title',
        '#story .story-col',
        '#story .story-carousel-outer',
        '#story .love-collage-heading',
        '#story .love-collage-piece',
        '#event .big-day-title',
        '#event .sched-item',
        '#event .sched-card-wrapper',
        '#party .entourage-title',
        '#party .entourage-row',
        '#party .entourage-role-parents',
        '#party .entourage-role-sponsors-title',
        '#party .entourage-role-secondary',
        '#party .entourage-single',
        '#party .entourage-divider',
        '#party .entourage-bearers',
        '#party .party-carousel-outer',
        '#attire .attire-title',
        '#attire .attire-desc',
        '#attire .attire-subtitle',
        '#attire .attire-swatches',
        '#registry .registry-title',
        '#registry .registry-desc',
        '#registry .registry-btn-desktop',
        '#rsvp .rsvp-heading',
        '#rsvp .rsvp-main-title',
        '#rsvp .rsvp-card',
        '#faqs .faq-title',
        '#faqs .faq-item'
    ];

    const targets = document.querySelectorAll(selectors.join(','));
    if (!targets.length) return;

    const observer = new IntersectionObserver(function(entries) {
        let batch = 0;
        entries.forEach(function(entry) {
            if (!entry.isIntersecting) return;
            // Stagger items that appear together so they cascade in.
            entry.target.style.animationDelay = Math.min(batch * 0.12, 0.6) + 's';
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
            batch++;
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    targets.forEach(function(el) {
        el.classList.add('reveal');
        observer.observe(el);
    });
})();

// Once any reveal animation finishes, drop its classes so it can never
// replay (e.g. when an RSVP step or layout is hidden and shown again).
document.addEventListener('animationend', function(e) {
    const el = e.target;
    if (e.animationName !== 'revealUp' || !el.classList.contains('reveal')) return;
    el.classList.remove('reveal', 'is-visible');
    el.style.animationDelay = '';
});

// ============================================
// Photo carousels - seamless loop. Each track holds
// the photos twice; it must slide exactly one full
// set before restarting, or the loop visibly jumps.
// (translateX(-50%) is relative to the visible strip,
// not the photo row, so the distance is measured.)
// Frames follow their photos' shapes, so one set can
// be narrower than a wide screen: the loop then slides
// several sets, with extra copies added to cover it.
// ============================================
(function() {
    const tracks = document.querySelectorAll('.story-carousel-track, .party-carousel-track');
    if (!tracks.length) return;

    // The HTML writes each set of photos out twice
    tracks.forEach(function(track) {
        track.dataset.setSize = Math.floor(track.children.length / 2);
    });

    function phoneLayout() {
        return document.documentElement.classList.contains('ipad') ||
            window.matchMedia('(max-width: 900px)').matches;
    }

    function measure() {
        // The entourage strip goes first: its speed is the one Our Story copies
        const ordered = Array.from(tracks).sort(function(a, b) {
            return b.classList.contains('party-carousel-track') - a.classList.contains('party-carousel-track');
        });
        let partySpeed = 0; // px per second
        ordered.forEach(function(track) {
            const frames = track.children;
            const setSize = Number(track.dataset.setSize);
            if (!setSize) return;
            const setWidth = frames[setSize].offsetLeft - frames[0].offsetLeft;
            if (setWidth <= 0) return;
            // Slide enough whole sets to cover the strip, and keep twice that many in the track
            const sets = Math.max(1, Math.ceil(track.parentElement.clientWidth / setWidth));
            while (frames.length < setSize * sets * 2) {
                for (let i = 0; i < setSize; i++) track.appendChild(frames[i].cloneNode(true));
            }
            const distance = setWidth * sets;
            track.style.setProperty('--loop-distance', distance + 'px');
            // Entourage: each photo takes 3.2s to scroll past. Our Story moves at
            // the entourage's on-screen speed (its wide landscape photos would
            // otherwise make it scroll faster).
            let duration = setSize * sets * 3.2;
            if (track.classList.contains('party-carousel-track')) {
                partySpeed = distance / duration;
            } else if (partySpeed) {
                duration = distance / partySpeed;
            }
            // Phones and iPads: each second slides 15% of the screen's width
            // (desktop: about 9%); without this the narrow screen makes the
            // strips race.
            if (phoneLayout()) {
                duration = distance / (track.parentElement.clientWidth * 0.15);
            }
            track.style.animationDuration = duration + 's';
            track._loopDistance = distance;
            track._autoSpeed = distance / duration;
            track._duration = duration;
        });
    }

    measure();
    window.addEventListener('load', measure);
    let timer;
    window.addEventListener('resize', function() {
        clearTimeout(timer);
        timer = setTimeout(measure, 200);
    });

    // Swipe / drag the strips left or right. The CSS animation keeps doing
    // the automatic slide (it runs off the main thread, so it stays smooth on
    // phones). Only while a finger or mouse moves a strip - and during the
    // short glide after a flick - does JavaScript move it; then the CSS
    // animation picks up again from exactly where the strip stopped.
    // Up/down swipes still scroll the page.
    tracks.forEach(function(track) {
        const strip = track.parentElement;
        let manual = false;   // is JavaScript moving the strip right now?
        let x = 0;            // how far the strip has slid while manual (px)
        let dragging = false;
        let decided = false;  // has this touch been judged sideways or up/down?
        let startX = 0, startY = 0, lastX = 0;
        let recent = [];      // [time, x] of the last moves, to measure flick speed
        let glideFrame = 0;
        let wheelTimer = 0;

        strip.classList.add('is-draggable');

        // Keep getting the finger's moves even if it leaves the strip
        function capture(id) {
            try { strip.setPointerCapture(id); } catch (err) {}
        }

        function wrap(v) {
            const d = track._loopDistance;
            return d ? ((v % d) + d) % d : v;
        }

        function paint() {
            x = wrap(x);
            track.style.transform = 'translate3d(' + (-x) + 'px, 0, 0)';
        }

        // Freeze the CSS animation where it is and let JavaScript move it
        function takeOver() {
            cancelAnimationFrame(glideFrame);
            clearTimeout(wheelTimer);
            if (manual) return;
            const m = new DOMMatrixReadOnly(getComputedStyle(track).transform);
            x = -m.m41;
            manual = true;
            // Only switch the animation off: its duration has to stay set
            track.style.animationName = 'none';
            paint();
        }

        // Hand back to the CSS animation, starting from the current spot
        function handBack() {
            if (!manual) return;
            manual = false;
            const d = track._loopDistance;
            const duration = track._duration || 0;
            // A negative delay starts the animation part-way through,
            // at the strip's current spot
            track.style.animationDelay = (d && duration ? -(wrap(x) / d) * duration : 0) + 's';
            track.style.transform = '';
            track.style.animationName = '';
        }

        // After a flick: keep moving, slowing smoothly to the normal speed,
        // then hand back to CSS
        function glide(velocity) {
            const target = track._autoSpeed || 0;
            let last = 0;
            function step(now) {
                const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
                last = now;
                velocity += (target - velocity) * (1 - Math.exp(-dt * 2));
                x += velocity * dt;
                paint();
                if (Math.abs(velocity - target) < 8) { handBack(); return; }
                glideFrame = requestAnimationFrame(step);
            }
            glideFrame = requestAnimationFrame(step);
        }

        // --- shared drag steps (used by touch and mouse) ---
        function begin(cx, cy) {
            dragging = true;
            decided = false;
            startX = lastX = cx;
            startY = cy;
            recent = [];
        }

        // Returns true while this gesture is a sideways drag of the strip.
        // deadZone: how far it must move before it's judged sideways or
        // up/down. Touch uses 0: iPhone Safari decides whether the page scrolls
        // on the very first move, so the strip has to claim the swipe then.
        function moveTo(cx, cy, deadZone) {
            if (!dragging) return false;
            if (!decided) {
                const dx = Math.abs(cx - startX), dy = Math.abs(cy - startY);
                if (dx === 0 && dy === 0) return false;
                if (dx < deadZone && dy < deadZone) return false;
                decided = true;
                if (dy > dx) { dragging = false; return false; } // up/down: page scrolls
                takeOver();
            }
            const now = performance.now();
            // The finger moves in screen px; the strip in page px, which the
            // wide-screen / iPad zoom (Index.html) scales up - and on iPads
            // the section is scaled up too (style.css, html.ipad)
            let zoom = parseFloat(document.documentElement.style.zoom) || 1;
            if (document.documentElement.classList.contains('ipad') && strip.closest('section')) {
                zoom *= parseFloat(getComputedStyle(strip.closest('section')).zoom) || 1;
            }
            x -= (cx - lastX) / zoom;
            paint();
            lastX = cx;
            recent.push([now, x]);
            while (recent.length > 2 && now - recent[0][0] > 100) recent.shift();
            strip.classList.add('is-dragging');
            return true;
        }

        function release() {
            if (!dragging) return;
            dragging = false;
            strip.classList.remove('is-dragging');
            if (!manual) return; // a tap: nothing moved
            // Keep the flick going (capped): speed over the last ~100ms of the
            // drag, or none if the finger had stopped before lifting
            let speed = 0;
            const now = performance.now();
            if (recent.length > 1 && now - recent[recent.length - 1][0] < 80) {
                const a = recent[0], b = recent[recent.length - 1];
                const span = Math.max(30, b[0] - a[0]);
                speed = (b[1] - a[1]) / (span / 1000);
            }
            glide(Math.max(-4000, Math.min(4000, speed)));
        }

        // --- touch (phones): touch events, so once a swipe is judged sideways
        // the page is told not to scroll. Otherwise Safari takes over as soon
        // as the finger drifts a little up or down, and cuts the swipe short.
        let touchId = null;
        strip.addEventListener('touchstart', function(e) {
            if (e.touches.length > 1) { touchId = null; release(); return; }
            const t = e.changedTouches[0];
            touchId = t.identifier;
            begin(t.clientX, t.clientY);
        }, { passive: true });

        strip.addEventListener('touchmove', function(e) {
            if (touchId === null) return;
            const t = Array.prototype.find.call(e.changedTouches, function(c) { return c.identifier === touchId; });
            if (!t) return;
            if (moveTo(t.clientX, t.clientY, 0) && e.cancelable) e.preventDefault();
        }, { passive: false });

        function touchEnd(e) {
            if (touchId === null) return;
            const ended = Array.prototype.some.call(e.changedTouches, function(c) { return c.identifier === touchId; });
            if (!ended) return;
            touchId = null;
            release();
        }
        strip.addEventListener('touchend', touchEnd);
        strip.addEventListener('touchcancel', touchEnd);

        // --- mouse (desktop): pointer events; touches are handled above
        strip.addEventListener('pointerdown', function(e) {
            if (e.pointerType !== 'mouse' || e.button !== 0) return;
            begin(e.clientX, e.clientY);
            decided = true; // a mouse drag is always sideways
            capture(e.pointerId);
            takeOver();
        });
        strip.addEventListener('pointermove', function(e) {
            if (e.pointerType === 'mouse') moveTo(e.clientX, e.clientY, 6);
        });
        strip.addEventListener('pointerup', function(e) {
            if (e.pointerType === 'mouse') release();
        });
        strip.addEventListener('lostpointercapture', function(e) {
            if (e.pointerType === 'mouse') release();
        });

        // Trackpads: two-finger sideways swipes move the strip too
        strip.addEventListener('wheel', function(e) {
            if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            e.preventDefault();
            takeOver();
            x += e.deltaX;
            paint();
            wheelTimer = setTimeout(function() { glide(0); }, 150);
        }, { passive: false });

        // Stop the browser dragging the photos themselves
        track.addEventListener('dragstart', function(e) { e.preventDefault(); });
    });
})();

// ============================================
// Background music toggle
// ============================================
(function() {
    const audio = document.getElementById('bgMusic');
    const btn = document.getElementById('musicToggle');
    if (!audio || !btn) return;
    let hideTimer;

    audio.volume = 0.6;

    // If the music file can't be loaded, hide the button instead of showing a dead one
    function hideButton() {
        btn.style.display = 'none';
    }
    audio.addEventListener('error', hideButton);
    audio.querySelectorAll('source').forEach(function(s) { s.addEventListener('error', hideButton); });

    const label = btn.querySelector('.music-toggle-label');
    function startMusic() {
        const p = audio.play();
        if (p && p.catch) p.catch(function(err) {
            console.warn('Music could not play:', err);
            if (err && err.name === 'NotSupportedError') hideButton();
            setPlaying(false);
        });
    }

    // The music starts by itself when the envelope is opened (browsers only
    // allow sound to start from a tap, and opening the envelope is one).
    const envelope = document.getElementById('openInvitation');
    if (envelope) envelope.addEventListener('click', function() {
        if (audio.paused) startMusic();
    }, { once: true });

    // A hint shows once, a moment after the invitation is revealed, then
    // fades away: 'Tap to turn off music' while it plays, or 'Tap to turn on
    // music' if the browser didn't let it start.
    function showHint() {
        if (label) label.textContent = audio.paused ? 'Tap to turn on music' : 'Tap to turn off music';
        clearTimeout(hideTimer);
        btn.classList.remove('label-hidden');
        hideTimer = setTimeout(function() { btn.classList.add('label-hidden'); }, 4000);
    }
    if (document.documentElement.classList.contains('invitation-revealed')) {
        setTimeout(showHint, 1200);
    } else {
        document.addEventListener('invitation:revealed', function() { setTimeout(showHint, 1200); }, { once: true });
    }

    function setPlaying(playing) {
        btn.classList.toggle('is-playing', playing);
        btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
        btn.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
    }

    btn.addEventListener('click', function() {
        // the hint has done its job once the button is used
        clearTimeout(hideTimer);
        btn.classList.add('label-hidden');
        if (audio.paused) startMusic();
        else audio.pause();
    });

    audio.addEventListener('play', function() { setPlaying(true); });
    audio.addEventListener('pause', function() { setPlaying(false); });
})();

// ============================================
// Phone navbar (text links across the top) - slides in when the invitation
// opens and stays. It underlines the tab of the section you're in (none on the hero; the logo
// takes you back there) - between tabs, e.g. the entourage and dress code
// after the schedule, the last tab passed stays marked - and its text turns
// light (.on-dark) when a dark section or photo is behind it.
// ============================================
(function() {
    const bar = document.getElementById('tabBar');
    if (!bar) return;
    const phone = window.matchMedia('(max-width: 480px)');
    const items = Array.from(bar.querySelectorAll('.tab-bar-item'));
    const sections = items.map(function(item) { return document.getElementById(item.dataset.section); });
    let revealed = false;
    let ticking = false;

    // What's behind the bar, measured from screenshots of each section on phones:
    // the hero photo turns dark about a third of the way down (under the pale
    // sky), the Registry photo starts about halfway down, the footer is dark,
    // and the Our Story photo strip is mid-dark. Everything else - the cream
    // sections, the Schedule green and map, the other photos - suits dark text.
    function darkBehindBar() {
        // middle of the bar where it rests when shown. iPads scale the bar
        // and the sections up (Index.html, style.css html.ipad), so there
        // everything is measured on the screen.
        const ipad = document.documentElement.classList.contains('ipad');
        const barZoom = ipad ? (parseFloat(document.documentElement.style.zoom) || 1) * (parseFloat(getComputedStyle(bar).zoom) || 1) : 1;
        const y = ipad ? parseFloat(getComputedStyle(bar).top) * barZoom + bar.getBoundingClientRect().height / 2
                       : parseFloat(getComputedStyle(bar).top) + bar.offsetHeight / 2;
        const under = document.elementsFromPoint(window.innerWidth / 2, y).find(function(el) {
            return !bar.contains(el);
        });
        if (!under) return false;
        if (under.closest('.story-carousel-outer')) return true;
        const section = under.closest('section, footer');
        if (!section) return false;
        const down = (y - section.getBoundingClientRect().top) /
            (ipad ? section.getBoundingClientRect().height : section.offsetHeight);
        if (section.id === 'hero') return down > 0.35;
        if (section.id === 'registry') return down > 0.5;
        return section.id === 'faqs';
    }

    function update() {
        ticking = false;
        if (!phone.matches) return;

        // The section you're in is the last one starting above 45% of the screen
        const line = window.innerHeight * 0.45;
        let current = -1;
        sections.forEach(function(section, i) {
            if (section && section.getBoundingClientRect().top <= line) current = i;
        });
        items.forEach(function(item, i) {
            item.classList.toggle('is-active', i === current);
            if (i === current) item.setAttribute('aria-current', 'location');
            else item.removeAttribute('aria-current');
        });

        bar.classList.toggle('on-dark', darkBehindBar());
        bar.classList.toggle('is-hidden', !revealed);
    }

    function requestUpdate() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);

    function onRevealed() {
        revealed = true;
        requestUpdate();
    }
    if (document.documentElement.classList.contains('invitation-revealed')) onRevealed();
    else document.addEventListener('invitation:revealed', onRevealed, { once: true });

    requestUpdate();
})();

// ============================================
// Desktop navbar (901px and up): brown words like the phone tab bar, turning
// light (.on-dark) when a dark photo or section is behind the links.
// Measured on desktops: the hero photo darkens about a quarter of the way
// down, the Registry photo about a fifth of the way down, and the FAQ footer
// is dark. The cream sections, the Schedule green and the dress code suit
// the brown.
// ============================================
(function() {
    const nav = document.querySelector('.hero-navbar');
    if (!nav) return;
    const desktop = window.matchMedia('(min-width: 901px)');
    let ticking = false;

    function darkBehindLinks() {
        const link = nav.querySelector('.nav-center a');
        if (!link) return false;
        const r = link.getBoundingClientRect();
        const y = r.top + r.height / 2;
        const under = document.elementsFromPoint(window.innerWidth / 2, y).find(function(el) {
            return !nav.contains(el);
        });
        if (!under) return false;
        const section = under.closest('section, footer');
        if (!section) return false;
        const down = (y - section.getBoundingClientRect().top) / section.offsetHeight;
        if (section.id === 'hero') return down > 0.25;
        if (section.id === 'registry') return down > 0.2;
        return section.id === 'faqs';
    }

    function update() {
        ticking = false;
        nav.classList.toggle('on-dark', desktop.matches && darkBehindLinks());
    }

    function requestUpdate() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    window.addEventListener('load', requestUpdate);
    requestUpdate();
})();

// ============================================
// Page scrollbar: visible while scrolling up, hidden while scrolling down
// and at the very top. Sizes use % of the bar, so the wide-screen zoom
// (see Index.html) does not matter.
// ============================================
(function() {
    const bar = document.querySelector('.page-scrollbar');
    const thumb = bar && bar.querySelector('.page-scrollbar-thumb');
    if (!bar || !thumb) return;

    let lastY = window.pageYOffset;
    let ticking = false;

    function update() {
        ticking = false;
        const y = window.pageYOffset;
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        const view = Math.min(1, window.innerHeight / doc.scrollHeight);
        const pos = Math.min(1, Math.max(0, y / max));

        thumb.style.height = (view * 100) + '%';
        thumb.style.top = (pos * (1 - view) * 100) + '%';

        if (y <= 0 || view >= 1) bar.classList.remove('is-visible');
        else if (y < lastY - 2) bar.classList.add('is-visible');
        else if (y > lastY + 2) bar.classList.remove('is-visible');
        lastY = y;
    }

    window.addEventListener('scroll', function() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
    }, { passive: true });
})();

// ============================================
// Navbars (desktop top bar and phone tab bar): slide away while scrolling
// down, come back while scrolling up or near the top. They stay put while
// the phone menu is open.
// ============================================
(function() {
    const navs = [document.querySelector('.hero-navbar'), document.getElementById('tabBar')].filter(Boolean);
    if (!navs.length) return;

    const TOP_ZONE = 80;   // always shown this close to the top (px)
    const STEP = 6;        // ignore tiny wobbles, e.g. iPhone bounce
    let lastY = window.pageYOffset;
    let ticking = false;

    function setAway(away) {
        navs.forEach(function(nav) { nav.classList.toggle('nav-away', away); });
    }

    function update() {
        ticking = false;
        const y = Math.max(0, window.pageYOffset);
        const menuOpen = !!document.querySelector('.mobile-menu.active');

        if (y < TOP_ZONE || menuOpen) {
            setAway(false);
            lastY = y;
            return;
        }
        if (y > lastY + STEP) {
            setAway(true);
            lastY = y;
        } else if (y < lastY - STEP) {
            setAway(false);
            lastY = y;
        }
    }

    window.addEventListener('scroll', function() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
    }, { passive: true });
})();

// ============================================
// Our Story collage: tap or click a polaroid to see it larger. The arrows,
// the left/right keys and a swipe move through the polaroids in date order;
// Esc, the close button or a tap outside the photo closes the view.
// ============================================
(function() {
    const cards = Array.from(document.querySelectorAll('.love-collage-card'));
    const viewer = document.getElementById('storyViewer');
    if (!cards.length || !viewer) return;

    const root = document.documentElement;
    const img = viewer.querySelector('.story-viewer-img');
    const count = viewer.querySelector('.story-viewer-count');
    const closeBtn = viewer.querySelector('.story-viewer-close');
    const prevBtn = viewer.querySelector('.story-viewer-prev');
    const nextBtn = viewer.querySelector('.story-viewer-next');
    let index = 0;
    let opener = null;
    let hideTimer = null;

    function show(i) {
        index = (i + cards.length) % cards.length;
        // the picture the card is showing (phones get the cards without flowers)
        const photo = cards[index].querySelector('img');
        img.src = photo.currentSrc || photo.src;
        img.alt = cards[index].getAttribute('aria-label') || '';
        count.textContent = (index + 1) + ' / ' + cards.length;
    }

    function open(i) {
        clearTimeout(hideTimer);
        opener = cards[i];
        show(i);
        viewer.hidden = false;
        root.classList.add('story-viewer-open');
        void viewer.offsetWidth; // start the fade from transparent
        viewer.classList.add('is-open');
        closeBtn.focus({ preventScroll: true });
    }

    function close() {
        if (viewer.hidden || !viewer.classList.contains('is-open')) return;
        viewer.classList.remove('is-open');
        root.classList.remove('story-viewer-open');
        hideTimer = setTimeout(function() { viewer.hidden = true; }, 250);
        if (opener) opener.focus({ preventScroll: true });
    }

    cards.forEach(function(card, i) {
        card.addEventListener('click', function() { open(i); });
    });
    prevBtn.addEventListener('click', function() { show(index - 1); });
    nextBtn.addEventListener('click', function() { show(index + 1); });
    viewer.addEventListener('click', function(e) {
        if (e.target.closest('[data-viewer-close]')) close();
    });

    document.addEventListener('keydown', function(e) {
        if (viewer.hidden) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            close();
        } else if (e.key === 'ArrowLeft') {
            show(index - 1);
        } else if (e.key === 'ArrowRight') {
            show(index + 1);
        } else if (e.key === 'Tab') {
            // keep keyboard focus on the viewer's buttons while it is open
            const buttons = [closeBtn, prevBtn, nextBtn];
            const at = buttons.indexOf(document.activeElement);
            e.preventDefault();
            buttons[(at + (e.shiftKey ? buttons.length - 1 : 1) + buttons.length) % buttons.length].focus();
        }
    });

    // swipe left/right to move to the next/previous polaroid
    let startX = null;
    let startY = null;
    viewer.addEventListener('touchstart', function(e) {
        if (e.touches.length !== 1) { startX = null; return; }
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
    }, { passive: true });
    viewer.addEventListener('touchend', function(e) {
        if (startX === null) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        startX = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) show(index + (dx < 0 ? 1 : -1));
    });
})();

// ============================================
// Phones: scale "Joseph & Kate" so it is almost as wide (97%) as the
// "You're invited to celebrate the wedding of" line above it. The names keep
// their look; only their size changes (style.css applies --names-fit).
// ============================================
(function() {
    const names = document.querySelector('#hero .couple-names');
    const welcome = document.querySelector('#hero .welcome-text');
    if (!names || !welcome) return;
    const phone = window.matchMedia('(max-width: 480px)');

    function inkWidth(el) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter(function(r) { return r.width > 0; });
        if (!rects.length) return 0;
        return Math.max.apply(null, rects.map(function(r) { return r.right; })) -
               Math.min.apply(null, rects.map(function(r) { return r.left; }));
    }

    function fit() {
        if (!phone.matches) {
            names.style.removeProperty('--names-fit');
            return;
        }
        const current = parseFloat(getComputedStyle(names).scale) || 1;
        const natural = inkWidth(names) / current;
        const target = inkWidth(welcome) * 0.97;
        if (natural > 0 && target > 0) names.style.setProperty('--names-fit', (target / natural).toFixed(4));
    }

    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    window.addEventListener('load', fit);
    window.addEventListener('resize', fit);
})();

// ============================================
// Entourage on phones: move the Flower Girls into the free space under the
// Groomsmen (and back to the bearers on wider screens, where the CSS lays
// them out under the Ring, Coin and Bible Bearers).
// ============================================
(function() {
    const flower = document.querySelector('.entourage-bearers .eb-flower');
    const groomsmen = Array.from(document.querySelectorAll('#party .entourage-role')).find(function(h) {
        return h.textContent.trim() === 'Groomsmen';
    });
    if (!flower || !groomsmen) return;
    const home = flower.parentElement;
    const groomsmenCol = groomsmen.parentElement;
    const phone = window.matchMedia('(max-width: 480px)');

    function place() {
        if (phone.matches) {
            if (flower.parentElement !== groomsmenCol) groomsmenCol.appendChild(flower);
            flower.classList.add('eb-flower-in-groomsmen');
        } else {
            if (flower.parentElement !== home) home.appendChild(flower);
            flower.classList.remove('eb-flower-in-groomsmen');
        }
    }

    place();
    if (phone.addEventListener) phone.addEventListener('change', place);
    else if (phone.addListener) phone.addListener(place);
})();

// ============================================
// Registry photo on phones, tablets and iPads: the title and text stack
// from the top, so with the longer text the couple would sit under the
// words. Size and place the photo so Joseph's hair starts just below the
// text (at every width), with the couple in the middle of the screen, and
// make the section tall enough to show them down to their feet.
// ============================================
(function() {
    const section = document.getElementById('registry');
    const desc = section && section.querySelector('.registry-desc');
    if (!section || !desc) return;

    const PHOTO_RATIO = 6048 / 4032; // height / width of registry.jpg
    const HAIR = 0.522;              // top of Joseph's hair, down the photo
    const MIDDLE = 0.452;            // the couple's midpoint, across the photo
    const FEET = 0.93;               // just below their feet and shadows
    const GAP = 40;                  // text bottom to the hair

    function phoneLayout() {
        return document.documentElement.classList.contains('ipad') ||
            window.matchMedia('(max-width: 900px)').matches;
    }
    function clear() {
        ['background-size', 'background-position', 'min-height', '--reg-shade'].forEach(function(p) {
            section.style.removeProperty(p);
        });
    }
    function place() {
        clear();
        if (!phoneLayout()) return;
        // getBoundingClientRect is zoomed on iPads; work in the page's own px
        const box = section.getBoundingClientRect();
        const scale = box.height / section.offsetHeight || 1;
        const descBottom = (desc.getBoundingClientRect().bottom - box.top) / scale;
        const width = section.clientWidth;
        const naturalHeight = section.offsetHeight;

        // As large as before (160% wide), or larger if needed so the hair
        // can sit below the text without leaving a gap above the photo
        let photoH = Math.max(1.6 * width * PHOTO_RATIO, (descBottom + GAP) / HAIR);
        // tall enough to show the feet, never shorter than before
        const height = Math.max(naturalHeight, descBottom + GAP + (FEET - HAIR) * photoH);
        // the photo must reach the section's bottom: grow it (keeping the
        // hair where it is) if it would stop short
        photoH = Math.max(photoH, (height - descBottom - GAP) / (1 - HAIR));
        const top = descBottom + GAP - HAIR * photoH;           // <= 0
        const photoW = photoH / PHOTO_RATIO;
        const left = width / 2 - MIDDLE * photoW;

        section.style.setProperty('background-size', photoW.toFixed(1) + 'px auto', 'important');
        section.style.setProperty('background-position', left.toFixed(1) + 'px ' + top.toFixed(1) + 'px', 'important');
        section.style.setProperty('min-height', Math.ceil(height) + 'px', 'important');
        // the shade behind the text (style.css) reaches just below it
        section.style.setProperty('--reg-shade', Math.round(descBottom + 60) + 'px');
    }

    let timer = null;
    function schedule() {
        clearTimeout(timer);
        timer = setTimeout(place, 100);
    }
    place();
    window.addEventListener('load', place);
    window.addEventListener('resize', schedule);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
})();

// ============================================
// Facebook on iPhone/iPad: Facebook's own browser keeps a white bar at the
// bottom of the screen that no page can cover (Messenger hides its bar on
// scroll; Facebook doesn't). The envelope screen offers to move the
// invitation to Safari (x-safari-https:, iOS 17 and later), which has no
// such bar. If Safari doesn't open, it says how to do it from Facebook's
// menu instead.
// ============================================
(function() {
    const box = document.getElementById('gateSafari');
    const btn = document.getElementById('gateSafariBtn');
    const tip = document.getElementById('gateSafariTip');
    if (!box || !btn || !tip) return;
    const ua = navigator.userAgent || '';
    const facebookApp = /FBAN\/FBIOS|FBIOS/.test(ua);
    const iOS = /iPhone|iPad|iPod/.test(ua) || (/^Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
    if (!facebookApp || !iOS) return;

    box.hidden = false;
    btn.addEventListener('click', function(e) {
        e.stopPropagation();
        window.location.href = 'x-safari-' + window.location.href;
        setTimeout(function() {
            if (document.visibilityState === 'visible') tip.hidden = false;
        }, 1500);
    });
})();
