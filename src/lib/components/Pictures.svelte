<script lang="ts">
	import { browser } from '$app/env';
	import type { PicturesEntity } from '#lib/types.js';
	import type { SwiperContainer } from 'swiper/element';
	import { stripHtml } from '#lib/utils/striphtml.js';
	import { attachTrackpadZoom } from '#lib/utils/trackpadZoom.js';
	import Icon from './Icon.svelte';

    /**
     * Represents the properties for the Pictures component.
     * @typedef {Object} Props
     * @property {PicturesEntity[]} [pictures=[]] - An optional array of PicturesEntity objects representing the images to be displayed.
     * @property {string} folder - The folder path where the images are stored.
     */
    interface Props {
        pictures?: PicturesEntity[];
        folder: string;
    }

    /**
     * Initializes the component props with default values.
     * @type {Props}
     */
    let { pictures = [], folder }: Props = $props();

    // Track if Swiper has been registered
    let swiperReady = $state(false);

    /** Fullscreen dialog element (native <dialog>, opened modally). */
    let lightbox = $state<HTMLDialogElement>();

    /** Index of the picture shown in the fullscreen view; null while closed. */
    let lightboxIndex = $state<number | null>(null);

    /** Swiper element inside the fullscreen dialog (exists only while open). */
    let lightboxSwiper = $state<SwiperContainer>();

    /** Maximum zoom factor in the fullscreen view (touch, double-click and trackpad). */
    const LIGHTBOX_MAX_ZOOM = 4;

    // Lazy-load Swiper registration only when component mounts in browser
    $effect(() => {
        if (browser && !swiperReady) {
            import('swiper/element/bundle').then(({ register }) => {
                register();
                swiperReady = true;
            });
        }
    });

    // Swiper's zoom module only understands touch pinches. A trackpad pinch
    // (ctrl + wheel, or Safari's gesture events) would otherwise zoom the page.
    $effect(() => {
        if (!lightbox) return;
        return attachTrackpadZoom(lightbox, () => lightboxSwiper?.swiper?.zoom, {
            maxRatio: LIGHTBOX_MAX_ZOOM
        });
    });

    /**
     * Opens the fullscreen view at the given picture.
     * @param index - Index of the clicked picture
     */
    function openLightbox(index: number): void {
        lightboxIndex = index;
        lightbox?.showModal();
    }

    /** Closes the fullscreen view; the dialog's close event resets the state. */
    function closeLightbox(): void {
        lightbox?.close();
    }

    /** Runs on every close (button, Esc key): removes the fullscreen swiper. */
    function handleLightboxClose(): void {
        lightboxIndex = null;
    }

    /**
     * Keeps Escape and the arrow keys inside the dialog. Page-level handlers must
     * not react while it is open: Overlay closes the article on Escape and
     * LogbookEntry switches entries on arrow keys (both on window), and the
     * background gallery's Swiper keyboard module listens on document.
     * Escape still closes the modal dialog natively; the arrow keys page the
     * fullscreen swiper, whose own keyboard module stays disabled for that reason.
     * @param event - Keyboard event from within the dialog
     */
    function handleLightboxKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            event.stopPropagation();
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.stopPropagation();
            event.preventDefault();
            if (event.key === 'ArrowLeft') {
                lightboxSwiper?.swiper?.slidePrev();
            } else {
                lightboxSwiper?.swiper?.slideNext();
            }
        }
    }

    /**
     * Builds the WebP variant path for a picture.
     * @param filename - JPEG filename
     * @returns Path to the WebP image
     */
    function webpSrc(filename: string): string {
        return `/images/${folder}/${filename.replace('.jpg', '.webp')}`;
    }
</script>

{#if browser && swiperReady}
	<p id="gallery-help" class="visually-hidden">
		Verwenden Sie die Pfeiltasten links/rechts oder die Navigationspfeile, um durch die Bilder zu blättern.
		Ein Klick auf ein Bild öffnet es im Vollbild; dort lässt es sich mit zwei Fingern oder per Doppelklick vergrößern.
	</p>

	<swiper-container
		class="mySwiper"
		style="--swiper-navigation-color: var(--color-text); --swiper-pagination-color: var(--color-text)"
		slides-per-view="1"
		navigation={true}
		pagination={false}
		centered-slides={true}
		centered-slides-bounds={true}
		effect="coverflow"
		thumbs-swiper=".mySwiper2"
		auto-height={true}
		loop={false}
		keyboard={{ enabled: true, onlyInViewport: false }}
		a11y={{ enabled: true }}
		role="region"
		aria-label="Bildergalerie"
		aria-describedby="gallery-help"
		>
		{#each pictures as { filename, title, text, sizebig }, index}
			<swiper-slide role="group" aria-label="Bild {index + 1} von {pictures.length}">
				<figure>
					<button
						type="button"
						class="zoom-trigger"
						aria-label="Bild {index + 1} von {pictures.length} im Vollbild anzeigen"
						onclick={() => openLightbox(index)}
					>
						<picture>
							<source srcset={webpSrc(filename)} type="image/webp" />
							<img
								class="main-image"
								src={`/images/${folder}/${filename}`}
								title={title}
								alt={stripHtml(text)}
								width={sizebig?.width}
								height={sizebig?.height}
							/>
						</picture>
					</button>
					<!--
						@html is used for formatted image captions from static JSON.
						Data source: src/lib/data/logbook.json (trusted static content)
					-->
					<figcaption>{@html text}</figcaption>
				</figure>
			</swiper-slide>
		{/each}
	</swiper-container>
	<!-- thumbs swiper -->
	<swiper-container class="mySwiper2"
		style="--swiper-pagination-top: 90px"
		space-between="5"
		slides-per-view="10"
		free-mode={true}
    	watch-slides-progress={true}
		pagination={true}
		pagination-clickable={true}
		role="list"
		aria-label="Bildvorschauen">
		{#each pictures as { filename, title, sizebig }}
			<swiper-slide role="listitem">
				<picture>
					<source srcset={webpSrc(filename)} type="image/webp" />
					<img
						class="main-image"
						src={`/images/${folder}/${filename}`}
						title={title}
						alt=""
						aria-hidden="true"
						width={sizebig?.width}
						height={sizebig?.height}
					/>
				</picture>
			</swiper-slide>
		{/each}
	</swiper-container>

	<!-- Fullscreen view: native modal dialog (Esc closes, focus stays inside) -->
	<dialog
		bind:this={lightbox}
		class="lightbox"
		aria-label="Bild im Vollbild"
		onclose={handleLightboxClose}
		onkeydown={handleLightboxKeyDown}
	>
		<button type="button" class="lightbox-close" aria-label="Vollbild schließen" onclick={closeLightbox}>
			<Icon name="x-circle" size="2rem" />
		</button>
		{#if lightboxIndex !== null}
			<swiper-container
				bind:this={lightboxSwiper}
				class="lightbox-swiper"
				style="--swiper-navigation-color: var(--color-text); --swiper-pagination-color: var(--color-text)"
				initial-slide={lightboxIndex}
				slides-per-view="1"
				navigation={true}
				pagination={{ type: 'fraction' }}
				zoom={{ maxRatio: LIGHTBOX_MAX_ZOOM, toggle: true }}
				a11y={{ enabled: true }}
				loop={false}
			>
				{#each pictures as { filename, title, text, sizebig }, index}
					<swiper-slide aria-label="Bild {index + 1} von {pictures.length}">
						<div class="swiper-zoom-container">
							<picture>
								<source srcset={webpSrc(filename)} type="image/webp" />
								<img
									src={`/images/${folder}/${filename}`}
									title={title}
									alt={stripHtml(text)}
									width={sizebig?.width}
									height={sizebig?.height}
									loading={index === lightboxIndex ? 'eager' : 'lazy'}
								/>
							</picture>
						</div>
						<!-- Trusted static caption, see note above -->
						<p class="lightbox-caption">{@html text}</p>
					</swiper-slide>
				{/each}
			</swiper-container>
		{/if}
	</dialog>
{/if}

<style lang="scss">
	@use '../scss/mixins';

	figure {
		margin: 0;
		padding: auto 0;
		width: 100%;

		img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
	}

	.zoom-trigger {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;

		&:focus-visible {
			@include mixins.focus-ring;
		}
	}

	figcaption {
		margin: var(--space-2-5) 0;
		font-style: italic;
	}

	swiper-container {
		width: 100%;
		height: 300px;
		margin-left: auto;
		margin-right: auto;
	}

	swiper-slide {
		text-align: center;
		font-size: 18px;
		display: flex;
		justify-content: center;
		align-items: center;
		background-size: cover;
		background-position: center;

		img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
	}

	.mySwiper {
		height: 80%;
		width: 100%;
	}

	.mySwiper2 {
		height: 20%;
		box-sizing: border-box;
		padding: var(--space-2-5) 0;

		swiper-slide {
			width: 25%;
			height: 100%;
			opacity: 0.4;
		}
	}

	:global(.swiper-slide-thumb-active) {
		opacity: 1 !important;
	}

	// ---------------------------------------------------------------------------
	// Fullscreen view
	// ---------------------------------------------------------------------------
	.lightbox {
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--color-surface-dark-deep);
		color: var(--color-text);
		overflow: hidden;

		&::backdrop {
			background: var(--color-surface-dark-deep);
		}
	}

	// Prevent the page behind the dialog from scrolling
	:global(html:has(dialog.lightbox[open])) {
		overflow: hidden;
	}

	.lightbox-close {
		position: absolute;
		top: var(--space-4);
		right: var(--space-4);
		z-index: var(--z-lightbox-controls);
		display: flex;
		padding: var(--space-1);
		border: 0;
		border-radius: var(--radius-full);
		background: var(--color-shadow-dark-strong);
		color: var(--color-text);
		cursor: pointer;
		transition: color var(--transition-fast);

		&:hover {
			color: var(--color-accent);
		}

		&:focus-visible {
			@include mixins.focus-ring;
		}
	}

	.lightbox-swiper {
		width: 100%;
		height: 100%;

		swiper-slide {
			flex-direction: column;
			overflow: hidden;
			// Swiper handles swipe and pinch via pointer events. With the default
			// touch-action the browser claims the two-finger gesture as page zoom
			// and cancels the pointers, so pinch-to-zoom never reaches Swiper.
			touch-action: none;
		}

		.swiper-zoom-container {
			flex: 1;
			min-height: 0;

			// Swiper's zoom transforms the <picture> (first match), so it must be a real box
			picture {
				display: flex;
				align-items: center;
				justify-content: center;
				width: 100%;
				height: 100%;
			}

			img {
				width: auto;
				height: auto;
				max-width: 100%;
				max-height: 100%;
				object-fit: contain;
			}
		}
	}

	.lightbox-caption {
		margin: 0;
		padding: var(--space-3) var(--space-4) var(--space-10);
		font-size: var(--font-size-md);
		font-style: italic;
	}
</style>
