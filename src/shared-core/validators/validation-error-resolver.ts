import {Injectable} from '@angular/core';
import {ValidationErrors} from '@angular/forms';

@Injectable({
  providedIn: 'root'
})
export class ValidationErrorResolver {
  private messages: Record<string, any> = {
    required: (field: string) => `${field} é obrigatório!`,
    pattern: (field: string) => `${field} tem formato inválido!`,
    email: (field: string) => `${field} tem formato de e-mail inválido!`,
    cpfNotValid: () => `O CPF informado é inválido.`,
    emailExist: () => `Este email já está sendo utilizado.`,
    cpfExist: () => `Este CPF já está sendo utilizado.`,
    cepError: () => `Não foi possível encontrar o CEP informado.`,
    invalidDate: (field: string) => `${field} tem formato de data inválido.`,
    minlength: (field: string, e: any) => `${field} deve ter pelo menos ${e.requiredLength} caracteres.`,
    maxlength: (field: string, e: any) => `${field} deve ter no máximo ${e.requiredLength} caracteres.`,
    matching: (field: string) => `${field} deve ser igual.`,
    cardLength: () => `O número do cartão deve conter 16 dígitos.`,
    brandNotAllowed: () => `A bandeira do cartão não é aceita.`,
    expiryFormat: () => `A validade deve estar no formato MM/AA.`,
    expired: () => `O cartão está vencido.`,
    serverError: (_: string, e: any) => e,
  };

  resolve(field: string, errors: ValidationErrors | null): string {
    if (!errors) return '';
    for (const key of Object.keys(errors)) {
      const resolver = this.messages[key];
      if (resolver) {
        const errorValue = errors[key];
        if (typeof resolver === 'function')
          return resolver(field, errorValue);
        return resolver;
      }
    }
    const first = Object.keys(errors)[0];
    return `${field}: ${first}`;
  }
}
