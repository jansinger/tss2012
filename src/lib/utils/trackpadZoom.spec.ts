import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { attachTrackpadZoom, type ZoomControl } from './trackpadZoom';

function createZoom(scale = 1): ZoomControl {
	const zoom: ZoomControl = {
		scale,
		in: vi.fn((ratio: number) => {
			zoom.scale = ratio;
		}),
		out: vi.fn(() => {
			zoom.scale = 1;
		})
	};
	return zoom;
}

function wheel(target: HTMLElement, deltaY: number, ctrlKey: boolean): WheelEvent {
	const event = new WheelEvent('wheel', { deltaY, ctrlKey, bubbles: true, cancelable: true });
	target.dispatchEvent(event);
	return event;
}

function gesture(target: HTMLElement, type: string, scale: number): Event {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'scale', { value: scale });
	target.dispatchEvent(event);
	return event;
}

describe('attachTrackpadZoom', () => {
	let target: HTMLElement;
	let zoom: ZoomControl;
	let detach: () => void;

	beforeEach(() => {
		target = document.createElement('div');
		document.body.append(target);
		zoom = createZoom();
		detach = attachTrackpadZoom(target, () => zoom, { maxRatio: 4 });
	});

	afterEach(() => {
		detach();
		target.remove();
	});

	describe('ctrl + wheel (trackpad pinch in Chrome, Firefox, Edge)', () => {
		it('zooms in on pinch-out and blocks page zoom', () => {
			const event = wheel(target, -50, true);

			expect(event.defaultPrevented).toBe(true);
			expect(zoom.scale).toBeGreaterThan(1);
		});

		it('anchors the first zoom step at scale 1 so Swiper keeps the image centred', () => {
			// Swiper's zoom.in(ratio) from an unzoomed slide has no stored position and
			// pans towards a corner; zoom.in(1) first stores a centred position.
			wheel(target, -50, true);
			wheel(target, -50, true);

			const ratios = vi.mocked(zoom.in).mock.calls.map(([ratio]) => ratio);
			expect(ratios[0]).toBe(1);
			expect(ratios[1]).toBeGreaterThan(1);
			expect(ratios.filter((ratio) => ratio === 1)).toHaveLength(1);
		});

		it('caps the scale at maxRatio', () => {
			for (let i = 0; i < 20; i++) wheel(target, -100, true);

			expect(zoom.scale).toBe(4);
		});

		it('zooms back out to 1 on pinch-in', () => {
			wheel(target, -50, true);
			for (let i = 0; i < 20; i++) wheel(target, 100, true);

			expect(zoom.out).toHaveBeenCalled();
			expect(zoom.scale).toBe(1);
		});

		it('ignores plain wheel scrolling', () => {
			const event = wheel(target, -50, false);

			expect(event.defaultPrevented).toBe(false);
			expect(zoom.in).not.toHaveBeenCalled();
		});
	});

	describe('Safari gesture events (macOS trackpad)', () => {
		it('scales relative to the scale at gesture start', () => {
			zoom.scale = 2;
			const start = gesture(target, 'gesturestart', 1);
			const change = gesture(target, 'gesturechange', 1.5);

			expect(start.defaultPrevented).toBe(true);
			expect(change.defaultPrevented).toBe(true);
			expect(zoom.in).toHaveBeenLastCalledWith(3);
		});

		it('ignores ctrl + wheel while a gesture is active', () => {
			gesture(target, 'gesturestart', 1);
			wheel(target, -50, true);

			expect(zoom.in).not.toHaveBeenCalled();
		});

		it('handles ctrl + wheel again after the gesture ends', () => {
			gesture(target, 'gesturestart', 1);
			gesture(target, 'gestureend', 1);
			wheel(target, -50, true);

			expect(zoom.in).toHaveBeenCalled();
		});
	});

	it('does nothing when no zoom control is available', () => {
		detach();
		detach = attachTrackpadZoom(target, () => undefined, { maxRatio: 4 });

		expect(() => wheel(target, -50, true)).not.toThrow();
	});

	it('removes its listeners on cleanup', () => {
		detach();
		wheel(target, -50, true);
		gesture(target, 'gesturechange', 2);

		expect(zoom.in).not.toHaveBeenCalled();
	});
});
