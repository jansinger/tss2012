import { fireEvent, render, waitFor } from '@testing-library/svelte';
import Pictures from './Pictures.svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PicturesEntity } from '#lib/types.js';

// Mock the swiper/element/bundle module to avoid async loading issues in tests
vi.mock('swiper/element/bundle', () => ({
	register: vi.fn()
}));

const pictures: PicturesEntity[] = [
	{ filename: 'pic1.jpg', title: 'Picture 1', text: 'Picture Text 1' },
	{ filename: 'pic2.jpg', title: 'Picture 2', text: 'Picture Text 2' }
];
const folder = 'testFolder';

describe('Pictures component', () => {
	it('renders pictures', async () => {
		const htmlPictures = render(Pictures, { pictures, folder });

		// Wait for the async Swiper registration and component to re-render
		await waitFor(() => {
			const allImages = htmlPictures.container.querySelectorAll('img');
			expect(allImages.length).toBeGreaterThan(0);
		});

		pictures.forEach((picture) => {
			// Main images have alt text for accessibility
			const mainImgElement = htmlPictures.getByAltText(picture.text) as HTMLImageElement;
			expect(mainImgElement.src).toContain(`${folder}/${picture.filename}`);
			expect(mainImgElement.alt).toContain(picture.text);
			expect(mainImgElement.title).toContain(picture.title);
		});

		// Verify all images are rendered (main + thumbnails); the lightbox is closed
		const allImages = htmlPictures.container.querySelectorAll('img');
		expect(allImages).toHaveLength(pictures.length * 2); // main + thumbnail for each picture
	});

	describe('fullscreen lightbox', () => {
		// jsdom does not implement the modal dialog API
		const showModal = vi.fn(function (this: HTMLDialogElement) {
			this.setAttribute('open', '');
		});
		const close = vi.fn(function (this: HTMLDialogElement) {
			this.removeAttribute('open');
			this.dispatchEvent(new Event('close'));
		});

		beforeEach(() => {
			HTMLDialogElement.prototype.showModal = showModal;
			HTMLDialogElement.prototype.close = close;
		});

		afterEach(() => {
			showModal.mockClear();
			close.mockClear();
		});

		async function renderReady() {
			const result = render(Pictures, { pictures, folder });
			await waitFor(() => expect(result.getByAltText('Picture Text 1')).toBeTruthy());
			return result;
		}

		it('offers an accessible button to enlarge each main image', async () => {
			const { getByRole } = await renderReady();

			expect(getByRole('button', { name: 'Bild 1 von 2 im Vollbild anzeigen' })).toBeTruthy();
			expect(getByRole('button', { name: 'Bild 2 von 2 im Vollbild anzeigen' })).toBeTruthy();
		});

		it('opens a modal dialog with a zoomable swiper starting at the clicked image', async () => {
			const { getByRole, container } = await renderReady();

			await fireEvent.click(getByRole('button', { name: 'Bild 2 von 2 im Vollbild anzeigen' }));

			expect(showModal).toHaveBeenCalledOnce();
			const dialog = container.querySelector('dialog') as HTMLDialogElement;
			expect(dialog.getAttribute('aria-label')).toBe('Bild im Vollbild');

			const lightboxSwiper = dialog.querySelector('swiper-container') as HTMLElement;
			expect(lightboxSwiper).toBeTruthy();
			expect(lightboxSwiper.getAttribute('initial-slide')).toBe('1');

			const zoomContainers = dialog.querySelectorAll('.swiper-zoom-container');
			expect(zoomContainers).toHaveLength(pictures.length);
			const zoomImg = zoomContainers[1].querySelector('img') as HTMLImageElement;
			expect(zoomImg.src).toContain(`${folder}/pic2.jpg`);
		});

		it('keeps Escape inside the dialog so page-level handlers (e.g. Overlay) do not navigate away', async () => {
			const { getByRole, container } = await renderReady();
			const windowKeyDown = vi.fn();
			window.addEventListener('keydown', windowKeyDown);

			await fireEvent.click(getByRole('button', { name: 'Bild 1 von 2 im Vollbild anzeigen' }));
			const dialog = container.querySelector('dialog') as HTMLDialogElement;
			await fireEvent.keyDown(dialog, { key: 'Escape' });
			await fireEvent.keyDown(dialog, { key: 'ArrowRight' });

			window.removeEventListener('keydown', windowKeyDown);
			expect(windowKeyDown).toHaveBeenCalledOnce();
			expect(windowKeyDown.mock.calls[0][0].key).toBe('ArrowRight');
		});

		it('closes the dialog via the close button and removes the lightbox swiper', async () => {
			const { getByRole, container } = await renderReady();

			await fireEvent.click(getByRole('button', { name: 'Bild 1 von 2 im Vollbild anzeigen' }));
			await fireEvent.click(getByRole('button', { name: 'Vollbild schließen' }));

			expect(close).toHaveBeenCalledOnce();
			await waitFor(() => {
				const dialog = container.querySelector('dialog') as HTMLDialogElement;
				expect(dialog.querySelector('swiper-container')).toBeNull();
			});
		});
	});
});
