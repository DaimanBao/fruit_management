import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { CatalogManagePageComponent } from './catalog-manage-page';

describe('CatalogManagePageComponent', () => {
  let component: CatalogManagePageComponent;
  let fixture: ComponentFixture<CatalogManagePageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogManagePageComponent],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogManagePageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
