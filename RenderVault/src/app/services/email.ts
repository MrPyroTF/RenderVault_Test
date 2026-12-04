import { Injectable } from '@angular/core';
import emailjs from '@emailjs/browser';

@Injectable({
  providedIn: 'root'
})
export class EmailService {
  //Credenciales de EmailJS
  private serviceId = 'service_xj4fn7q';
  private orderTemplateId = 'template_vjf6evd';
  private registerTemplateId = 'template_wzqy2co';
  private publicKey = 'lxcAsElzwVw3ve67E';

  constructor() { }

  sendOrderEmail(userEmail: string, cartItems: any[]): Promise<any> {
    // Generar la lista de los productos y sus formatos
    const productsListHTML = cartItems
      .map(item => `• ${item.title} (Formato: ${item.fileType}) - $${item.price.toFixed(2)}`)
      .join('\n');

    const subtotal = cartItems.reduce((acc, item) => acc + (item.price * (item.quantity || 1)), 0);

    const templateParams = {
      to_email: userEmail,
      cart_details: productsListHTML,
      total_amount: subtotal.toFixed(2)
    };

    return emailjs.send(this.serviceId, this.orderTemplateId, templateParams, this.publicKey);
  }

  sendRegistrationEmail(data: {
    email: string;
    fullName: string;
    username: string;
    userType: string;
  }): Promise<any> {
    const templateParams = {
      email: data.email,
      to_email: data.email,
      to_name: data.fullName,
      nombre_completo: data.fullName,
      username: data.username,
      nombre_usuario: data.username,
      tipo_usuario: data.userType
    };

    return emailjs.send(this.serviceId, this.registerTemplateId, templateParams, this.publicKey);
  }
}
