import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, input, output } from '@angular/core';

/**
 * Превью картинки итогов перед скачиванием (порт из prototype/, v1).
 * Кнопка «Скачать PNG» сохраняет файл; если окружение блокирует загрузки
 * (встраивание в iframe с sandbox), картинку можно сохранить через контекстное меню.
 */
@Component({
  selector: 'bz-download-preview',
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dp-title">
      <h2 id="dp-title">Ваши итоги {{ year() }}</h2>
      <div class="preview-scroll">
        <img [src]="url()" [alt]="'Итоги ' + year()" />
      </div>
      <footer class="dialog-foot">
        <p class="hint">
          Если файл не скачался, нажмите на картинку правой кнопкой (или удерживайте на телефоне) и сохраните её.
        </p>
        <div class="actions">
          <button type="button" class="dp-close" (click)="closed.emit()">Закрыть</button>
          <a class="dp-save" [href]="url()" [attr.download]="fileName()">Скачать PNG</a>
        </div>
      </footer>
    </div>
  `,
  styleUrl: './download-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
})
export class DownloadPreview {
  readonly url = input.required<string>();
  readonly fileName = input.required<string>();
  readonly year = input.required<number>();
  readonly closed = output<void>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() => this.el.nativeElement.querySelector<HTMLElement>('a.dp-save')?.focus());
  }
}
