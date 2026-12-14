import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { CustomerOrderDetailPageComponent } from './customer-order-detail-page';

describe('CustomerOrderDetailPageComponent', () => {
  let component: CustomerOrderDetailPageComponent;
  let fixture: ComponentFixture<CustomerOrderDetailPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CustomerOrderDetailPageComponent],
      providers: [provideHttpClient(), provideRouter([{ path: 'orders', children: [] }])],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerOrderDetailPageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
